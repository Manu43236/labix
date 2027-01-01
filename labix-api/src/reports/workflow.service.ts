import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, WorkflowStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NumberService } from '../common/number.service';
import { ContainersService } from '../containers/containers.service';
import { RangesService } from '../ranges/ranges.service';
import { InvoicesService } from '../invoices/invoices.service';
import { PatientsService } from '../patients/patients.service';
import { AddSamplesDto, CollectDto, CollectSampleDto, EnterResultDto, NewCollectionDto, RejectSampleDto, SendBackDto } from './dto';

// Collection → results → verification. Each lab item moves through:
// PENDING → COLLECTED → RECEIVED → IN_PROGRESS → RESULTED → VERIFIED
//
// A test (invoice item) may require several physical samples (e.g. blood +
// urine). Each required sample is a Sample row collected independently. An item
// stays in Collection (PENDING) until every required sample is collected; once
// all are collected it moves to COLLECTED and enters the Result Entry worklist.
@Injectable()
export class WorkflowService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private numbers: NumberService,
    private containers: ContainersService,
    private ranges: RangesService,
    private invoices: InvoicesService,
    private patients: PatientsService,
  ) {}

  // ---- New Collection (COLLECTOR one-shot, offline-safe) ----
  //
  // Creates everything a home collection needs in one call: resolve/create the
  // patient, open the visit (+ its test ids), take payment, and collect the
  // samples so the visit lands in the Technician queue. Idempotent on
  // `idempotencyKey`: a retried offline capture carries the same key and gets the
  // already-created visit back instead of a duplicate (the unique DB constraint
  // is the hard guarantee; this just returns a friendly result on the fast path).
  async createCollection(tenantId: string, dto: NewCollectionDto, actorId: string) {
    const existing = await this.prisma.invoice.findUnique({ where: { idempotencyKey: dto.idempotencyKey } });
    if (existing) {
      if (existing.tenantId !== tenantId) throw new ForbiddenException('Collection belongs to another lab');
      return this.invoices.findOne(tenantId, existing.id);
    }

    // Resolve the patient: existing id wins; otherwise register a new member on
    // this mobile (force: shared-household numbers must not be blocked here).
    let patientId = dto.patient.id;
    if (!patientId) {
      if (!dto.patient.name || !dto.patient.gender || dto.patient.age == null) {
        throw new BadRequestException('New patient needs name, gender and age');
      }
      const patient = await this.patients.create(
        tenantId,
        {
          name: dto.patient.name,
          mobile: dto.patient.mobile,
          gender: dto.patient.gender,
          age: dto.patient.age,
          relation: dto.patient.relation,
          address: dto.patient.address,
          force: true,
        },
        actorId,
      );
      patientId = patient.id;
    }

    // Open the visit, stamping the idempotency key. A racing retry loses the
    // unique-key insert and is mapped back to the existing visit.
    let invoice: { id: string; items: { id: string }[] };
    try {
      invoice = await this.invoices.create(
        tenantId,
        { patientId, items: dto.items, discount: dto.discount },
        actorId,
        dto.idempotencyKey,
      );
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const dup = await this.prisma.invoice.findUnique({ where: { idempotencyKey: dto.idempotencyKey } });
        if (dup) return this.invoices.findOne(tenantId, dup.id);
      }
      throw e;
    }

    if (dto.payment) {
      await this.invoices.addPayment(tenantId, invoice.id, dto.payment, actorId);
    }

    // Collect every ordered test's samples now (default) so the visit advances to
    // the Technician queue. collect() is idempotent and assigns serials.
    if (dto.collectNow !== false) {
      for (const item of invoice.items) {
        await this.collect(
          tenantId,
          item.id,
          { collectedAt: dto.collectedAt, sampleCondition: dto.sampleCondition, remarks: dto.remarks },
          actorId,
        );
      }
    }

    await this.audit.log({
      userId: actorId,
      tenantId,
      action: 'NEW_COLLECTION',
      entity: 'Invoice',
      entityId: invoice.id,
      meta: { idempotencyKey: dto.idempotencyKey, items: dto.items.length, collected: dto.collectNow !== false, paid: !!dto.payment },
    });
    return this.invoices.findOne(tenantId, invoice.id);
  }

  private async getItem(tenantId: string, itemId: string) {
    const item = await this.prisma.invoiceItem.findFirst({
      where: { id: itemId, invoice: { tenantId } },
      include: { invoice: { select: { id: true, number: true, reportNumber: true } } },
    });
    if (!item) throw new NotFoundException('Test item not found');
    return item;
  }

  // Required sample types for a test: the test's sampleTypes list, else its
  // legacy single sampleType. De-duplicated (normalised) so one required
  // container of a given type yields exactly one sample row.
  private requiredSampleTypes(master: { sampleType: string; sampleTypes: string | null }): string[] {
    let types: string[] = [master.sampleType];
    if (master.sampleTypes) {
      try {
        const parsed = JSON.parse(master.sampleTypes);
        if (Array.isArray(parsed) && parsed.length) types = parsed.map((s) => String(s));
      } catch {
        /* fall through to legacy single */
      }
    }
    const seen = new Set<string>();
    const out: string[] = [];
    for (const t of types) {
      const key = t.trim().toUpperCase();
      if (key && !seen.has(key)) {
        seen.add(key);
        out.push(t);
      }
    }
    return out;
  }

  // Materialise the pending Sample rows for an item from its test's required
  // sample types, if they don't exist yet. Safe for existing orders.
  //
  // This runs in the collection-queue READ path, which is hit concurrently (the
  // Lab Work badge and the Collection list both fetch /workflow/collection at
  // once). A plain count-then-insert let both callers pass the "no samples yet"
  // check and insert — producing duplicate samples (e.g. two Purple EDTA tubes
  // for one CBC). We serialise on the InvoiceItem row (SELECT … FOR UPDATE) and
  // re-check inside the transaction so exactly one caller materialises.
  private async ensureSamples(tenantId: string, itemId: string): Promise<void> {
    if ((await this.prisma.sample.count({ where: { invoiceItemId: itemId } })) > 0) return;
    const item = await this.prisma.invoiceItem.findUnique({
      where: { id: itemId },
      include: { masterTest: { select: { sampleType: true, sampleTypes: true } } },
    });
    if (!item) return;
    const types = this.requiredSampleTypes(item.masterTest);
    if (types.length === 0) return;

    // Resolve container + lab number (reads) before the critical section.
    const labNumber = await this.numbers.labNumberFor(tenantId);
    const resolved: Array<{ sampleType: string; containerId: string | null }> = [];
    for (const sampleType of types) {
      resolved.push({ sampleType, containerId: await this.containers.containerIdForSample(tenantId, item.masterTestId, sampleType) });
    }

    await this.prisma.$transaction(async (tx) => {
      // Row lock: a second concurrent queue fetch blocks here, then sees the
      // samples already created below and bails — no duplicates.
      await tx.$queryRaw`SELECT id FROM \`InvoiceItem\` WHERE id = ${itemId} FOR UPDATE`;
      if ((await tx.sample.count({ where: { invoiceItemId: itemId } })) > 0) return;
      const data: Array<{ invoiceItemId: string; sampleType: string; number: string; containerId: string | null }> = [];
      for (const r of resolved) {
        data.push({
          invoiceItemId: itemId,
          sampleType: r.sampleType,
          number: await this.numbers.assign('SAMPLE', tenantId, labNumber, tx),
          containerId: r.containerId,
        });
      }
      await tx.sample.createMany({ data });
    });
  }

  // Create Sample rows, each with its own collection id (COL-…) and the
  // container resolved for that sample type (lab override honoured; null when
  // no container maps — collection then shows the bare sample type).
  private async createSamples(tenantId: string, itemId: string, masterTestId: string, types: string[]): Promise<void> {
    if (types.length === 0) return;
    const labNumber = await this.numbers.labNumberFor(tenantId);
    const data: Array<{ invoiceItemId: string; sampleType: string; number: string; containerId: string | null }> = [];
    for (const sampleType of types) {
      data.push({
        invoiceItemId: itemId,
        sampleType,
        number: await this.numbers.assign('SAMPLE', tenantId, labNumber),
        containerId: await this.containers.containerIdForSample(tenantId, masterTestId, sampleType),
      });
    }
    await this.prisma.sample.createMany({ data });
  }

  // Lab-wise daily serial, e.g. 2612-001: DDMM of the collection date + a
  // per-tenant daily sequence (3 digits, grows past 999). Resets each day.
  private async nextSerial(tenantId: string, when: Date): Promise<string> {
    const start = new Date(when.getFullYear(), when.getMonth(), when.getDate());
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    const used = await this.prisma.sample.count({
      where: {
        serial: { not: null },
        collectedAt: { gte: start, lt: end },
        invoiceItem: { invoice: { tenantId } },
      },
    });
    const dd = String(when.getDate()).padStart(2, '0');
    const mm = String(when.getMonth() + 1).padStart(2, '0');
    return `${dd}${mm}-${String(used + 1).padStart(3, '0')}`;
  }

  // Flat row for the collection queue/drawer: everything the collect screen
  // needs, including the per-sample breakdown.
  private async itemRow(itemId: string) {
    const it = await this.prisma.invoiceItem.findUnique({
      where: { id: itemId },
      include: {
        invoice: {
          select: {
            number: true,
            visitNumber: true,
            total: true,
            paid: true,
            scheduledAt: true,
            createdAt: true,
            patient: { select: { name: true, mobile: true, age: true, gender: true, address: true } },
          },
        },
        masterTest: { select: { sampleType: true } },
        samples: {
          orderBy: { createdAt: 'asc' },
          include: { collectedBy: { select: { name: true } }, container: true },
        },
      },
    });
    if (!it) return null;
    const collectedCount = it.samples.filter((s) => s.collected).length;
    return {
      id: it.id,
      number: it.number, // TS-<lab>-<seq>
      testName: it.testName,
      price: it.price,
      sampleType: it.masterTest.sampleType, // legacy single (mobile)
      status: it.status,
      barcode: it.barcode,
      collectedAt: it.collectedAt,
      invoiceNumber: it.invoice.number,
      visitNumber: it.invoice.visitNumber,
      balance: it.invoice.total - it.invoice.paid,
      scheduledAt: it.invoice.scheduledAt ?? it.invoice.createdAt,
      invoiceCreatedAt: it.invoice.createdAt,
      patientName: it.invoice.patient.name,
      patientMobile: it.invoice.patient.mobile,
      patientAge: it.invoice.patient.age,
      patientGender: it.invoice.patient.gender,
      patientAddress: it.invoice.patient.address,
      samplesTotal: it.samples.length,
      samplesCollected: collectedCount,
      movedToResultEntry: it.status !== WorkflowStatus.PENDING,
      samples: it.samples.map((s) => ({
        id: s.id,
        number: s.number,
        sampleType: s.sampleType,
        serial: s.serial,
        collected: s.collected,
        collectedAt: s.collectedAt,
        condition: s.condition,
        remarks: s.remarks,
        collectedByName: s.collectedBy?.name ?? null,
        // Container (tube) info for the checklist / label / cap-colour chip.
        containerId: s.containerId,
        containerName: s.container?.name ?? null,
        capColour: s.container?.capColour ?? null,
        additive: s.container?.additive ?? null,
        volume: s.container?.volume ?? null,
        sterile: s.container?.sterile ?? null,
        rejectedAt: s.rejectedAt,
        rejectReason: s.rejectReason,
        rejectRemarks: s.rejectRemarks,
        rejectedCount: s.rejectedCount,
      })),
    };
  }

  // Items awaiting collection (COLLECTOR worklist) — those with uncollected
  // samples. Ensures each has its sample rows materialised. Optional page/limit:
  // when limit is set, returns the page slice; the count query reflects the full
  // queue (callers that omit limit — e.g. Lab Work tab counts — get everything).
  async collectionQueue(tenantId: string, page?: number, limit?: number) {
    const where: Prisma.InvoiceItemWhereInput = { invoice: { tenantId }, status: WorkflowStatus.PENDING, cancelledAt: null };
    const [total, items] = await Promise.all([
      this.prisma.invoiceItem.count({ where }),
      this.prisma.invoiceItem.findMany({
        where,
        select: { id: true },
        orderBy: [{ invoice: { scheduledAt: 'asc' } }, { invoice: { createdAt: 'asc' } }],
        ...(limit ? { skip: ((page ?? 1) - 1) * limit, take: limit } : {}),
      }),
    ]);
    for (const { id } of items) await this.ensureSamples(tenantId, id);
    const rows = await Promise.all(items.map(({ id }) => this.itemRow(id)));
    return { items: rows.filter((r): r is NonNullable<typeof r> => r !== null), total };
  }

  // Collection history: physical samples already collected, newest first.
  // Scoping is SERVER-forced: a COLLECTOR only ever sees their own collections
  // (the caller's collectorId is ignored); ADMIN/MANAGER see all and may filter
  // by collector. Date defaults to today; an explicit from/to gives a range.
  // Returns the rows plus separate sample and patient counts.
  async collectionHistory(
    tenantId: string,
    opts: { ownCollectorId?: string | null; collectorId?: string; from?: string; to?: string },
  ) {
    const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const now = new Date();
    const start = opts.from ? dayStart(new Date(opts.from)) : dayStart(now);
    const endBase = opts.to ? new Date(opts.to) : start;
    const end = new Date(dayStart(endBase).getTime() + 24 * 60 * 60 * 1000); // inclusive day

    // ownCollectorId set → COLLECTOR: lock to self, ignore any collectorId filter.
    const collectorFilter = opts.ownCollectorId ?? opts.collectorId;

    const where: Prisma.SampleWhereInput = {
      collected: true,
      collectedAt: { gte: start, lt: end },
      invoiceItem: { invoice: { tenantId } },
      ...(collectorFilter ? { collectedById: collectorFilter } : {}),
    };

    const samples = await this.prisma.sample.findMany({
      where,
      orderBy: { collectedAt: 'desc' },
      include: {
        collectedBy: { select: { name: true } },
        container: { select: { name: true, capColour: true } },
        invoiceItem: {
          select: {
            testName: true,
            number: true,
            invoice: { select: { number: true, visitNumber: true, patientId: true, patient: { select: { name: true, mobile: true } } } },
          },
        },
      },
    });

    const patientIds = new Set<string>();
    const items = samples.map((s) => {
      const inv = s.invoiceItem.invoice;
      patientIds.add(inv.patientId);
      return {
        id: s.id,
        number: s.number, // COL-<lab>-<seq>
        serial: s.serial,
        sampleType: s.sampleType,
        containerName: s.container?.name ?? null,
        capColour: s.container?.capColour ?? null,
        condition: s.condition,
        collectedAt: s.collectedAt,
        collectedByName: s.collectedBy?.name ?? null,
        testName: s.invoiceItem.testName,
        testNumber: s.invoiceItem.number,
        patientName: inv.patient.name,
        patientMobile: inv.patient.mobile,
        invoiceNumber: inv.number,
        visitNumber: inv.visitNumber,
        rejectedCount: s.rejectedCount,
      };
    });

    return { items, samplesCount: items.length, patientsCount: patientIds.size };
  }

  // Collect one physical sample. Assigns a serial, records who/when/condition,
  // and — when every required sample of the item is collected — advances the
  // item to COLLECTED so it enters Result Entry. Idempotent per sample.
  async collectSample(tenantId: string, sampleId: string, dto: CollectSampleDto, actorId: string) {
    const sample = await this.prisma.sample.findFirst({
      where: { id: sampleId, invoiceItem: { invoice: { tenantId } } },
      include: { invoiceItem: { select: { id: true, status: true } } },
    });
    if (!sample) throw new NotFoundException('Sample not found');

    const itemId = sample.invoiceItem.id;
    if (!sample.collected) {
      const when = dto.collectedAt ? new Date(dto.collectedAt) : new Date();
      const serial = await this.nextSerial(tenantId, when);
      await this.prisma.sample.update({
        where: { id: sampleId },
        data: {
          collected: true,
          collectedAt: when,
          collectedById: actorId,
          condition: dto.condition,
          remarks: dto.remarks,
          serial,
          // A collector may collect into an alternative container — stamp it.
          ...(dto.containerId ? { containerId: dto.containerId } : {}),
        },
      });
      await this.audit.log({
        userId: actorId,
        tenantId,
        action: 'SAMPLE_COLLECT',
        entity: 'Sample',
        entityId: sampleId,
        meta: { serial, sampleType: sample.sampleType, itemId, containerId: dto.containerId ?? sample.containerId },
      });
    }

    await this.advanceItemIfCollected(tenantId, itemId, actorId);
    return this.itemRow(itemId);
  }

  // Advance an item to COLLECTED once all its samples are in. Shared by the
  // per-sample, group, and legacy collect paths.
  private async advanceItemIfCollected(tenantId: string, itemId: string, actorId: string): Promise<void> {
    const item = await this.prisma.invoiceItem.findUnique({ where: { id: itemId }, select: { status: true } });
    if (!item || item.status !== WorkflowStatus.PENDING) return;
    const remaining = await this.prisma.sample.count({ where: { invoiceItemId: itemId, collected: false } });
    if (remaining > 0) return;
    const last = await this.prisma.sample.findFirst({ where: { invoiceItemId: itemId }, orderBy: { collectedAt: 'desc' } });
    await this.prisma.invoiceItem.update({
      where: { id: itemId },
      data: {
        status: WorkflowStatus.COLLECTED,
        collectedAt: last?.collectedAt ?? new Date(),
        sampleCondition: last?.condition ?? undefined,
        barcode: last?.serial ?? undefined,
      },
    });
    await this.audit.log({ userId: actorId, tenantId, action: 'WORKFLOW_COLLECTED', entity: 'InvoiceItem', entityId: itemId });
  }

  // Collect a whole container at once — the consolidated checklist row (same
  // tube may serve several tests across the visit). All given samples share one
  // accession serial and collection time/condition; each parent item advances
  // when its samples are all in. Idempotent per sample.
  async collectContainerGroup(tenantId: string, sampleIds: string[], dto: CollectSampleDto, actorId: string) {
    const ids = Array.from(new Set(sampleIds));
    if (ids.length === 0) throw new BadRequestException('No samples to collect');
    const samples = await this.prisma.sample.findMany({
      where: { id: { in: ids }, invoiceItem: { invoice: { tenantId } } },
      select: { id: true, collected: true, sampleType: true, invoiceItemId: true },
    });
    if (samples.length === 0) throw new NotFoundException('Samples not found');
    const when = dto.collectedAt ? new Date(dto.collectedAt) : new Date();
    const serial = await this.nextSerial(tenantId, when); // one shared serial for the tube
    const itemIds = new Set<string>();
    for (const s of samples) {
      itemIds.add(s.invoiceItemId);
      if (s.collected) continue;
      await this.prisma.sample.update({
        where: { id: s.id },
        data: { collected: true, collectedAt: when, collectedById: actorId, condition: dto.condition, remarks: dto.remarks, serial, ...(dto.containerId ? { containerId: dto.containerId } : {}) },
      });
      await this.audit.log({ userId: actorId, tenantId, action: 'SAMPLE_COLLECT', entity: 'Sample', entityId: s.id, meta: { serial, sampleType: s.sampleType, grouped: true } });
    }
    for (const itemId of itemIds) await this.advanceItemIfCollected(tenantId, itemId, actorId);
    return { ok: true, serial, collected: samples.length };
  }

  // Reject a collected sample (wrong tube, insufficient, clotted, haemolysed,
  // leaking…). The sample is set back to uncollected so the test re-enters
  // Collection (recollection), the reason/who/when are recorded, the prior serial
  // is kept in the audit meta, and the parent item is reopened to PENDING. Full
  // audit of previous → new state.
  async rejectSample(tenantId: string, sampleId: string, dto: RejectSampleDto, actorId: string) {
    const sample = await this.prisma.sample.findFirst({
      where: { id: sampleId, invoiceItem: { invoice: { tenantId } } },
      include: { invoiceItem: { select: { id: true, status: true } } },
    });
    if (!sample) throw new NotFoundException('Sample not found');
    const itemId = sample.invoiceItem.id;
    const prevSerial = sample.serial;
    const prevStatus = sample.invoiceItem.status;

    await this.prisma.sample.update({
      where: { id: sampleId },
      data: {
        collected: false,
        collectedAt: null,
        serial: null, // a fresh serial is minted on recollection
        condition: 'Rejected',
        rejectedAt: new Date(),
        rejectedById: actorId,
        rejectReason: dto.reason,
        rejectRemarks: dto.remarks,
        rejectedCount: { increment: 1 },
      },
    });

    // Reopen the test to Collection so the affected sample is re-drawn. Entered
    // results, if any, are preserved on the item (not cleared).
    if (prevStatus !== WorkflowStatus.PENDING && prevStatus !== WorkflowStatus.VERIFIED) {
      await this.prisma.invoiceItem.update({ where: { id: itemId }, data: { status: WorkflowStatus.PENDING } });
    }

    await this.audit.log({
      userId: actorId,
      tenantId,
      action: 'SAMPLE_REJECT',
      entity: 'Sample',
      entityId: sampleId,
      meta: { reason: dto.reason, remarks: dto.remarks ?? null, prevSerial, fromStatus: prevStatus, toStatus: WorkflowStatus.PENDING, itemId },
    });
    return this.itemRow(itemId);
  }

  // Container-wise consolidated collection checklist for one visit: samples
  // across all the visit's tests grouped by container (a shared tube counts
  // once). One row per container with its underlying samples + collect state.
  async visitCollection(tenantId: string, invoiceId: string) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id: invoiceId, tenantId }, select: { id: true } });
    if (!invoice) throw new NotFoundException('Visit not found');
    const items = await this.prisma.invoiceItem.findMany({ where: { invoiceId, cancelledAt: null }, select: { id: true } });
    for (const it of items) await this.ensureSamples(tenantId, it.id);

    const samples = await this.prisma.sample.findMany({
      where: { invoiceItem: { invoiceId, cancelledAt: null } },
      include: { container: true, invoiceItem: { select: { id: true, testName: true, number: true } }, collectedBy: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });

    const groups = new Map<string, any>();
    for (const s of samples) {
      const key = s.containerId ?? `TYPE:${s.sampleType.toUpperCase()}`;
      let g = groups.get(key);
      if (!g) {
        g = {
          key,
          containerId: s.containerId,
          containerName: s.container?.name ?? s.sampleType.toUpperCase(),
          sampleType: s.container?.sampleType ?? s.sampleType,
          capColour: s.container?.capColour ?? null,
          additive: s.container?.additive ?? null,
          volume: s.container?.volume ?? null,
          sterile: s.container?.sterile ?? null,
          tests: [] as Array<{ itemId: string; testName: string; number: string | null }>,
          samples: [] as any[],
        };
        groups.set(key, g);
      }
      if (!g.tests.some((t: any) => t.itemId === s.invoiceItem.id)) {
        g.tests.push({ itemId: s.invoiceItem.id, testName: s.invoiceItem.testName, number: s.invoiceItem.number });
      }
      g.samples.push({
        id: s.id,
        number: s.number,
        sampleType: s.sampleType,
        serial: s.serial,
        collected: s.collected,
        collectedAt: s.collectedAt,
        condition: s.condition,
        remarks: s.remarks,
        collectedByName: s.collectedBy?.name ?? null,
        rejectedAt: s.rejectedAt,
        rejectReason: s.rejectReason,
        rejectRemarks: s.rejectRemarks,
        rejectedCount: s.rejectedCount,
        testName: s.invoiceItem.testName,
      });
    }

    const rows = Array.from(groups.values()).map((g) => ({
      ...g,
      total: g.samples.length,
      collected: g.samples.filter((x: any) => x.collected).length,
      pending: g.samples.filter((x: any) => !x.collected).length,
    }));
    return rows;
  }

  // Add ad-hoc samples to a test. Each becomes an uncollected Sample row that
  // then collects exactly like a predefined one (own serial, condition, remarks,
  // tube label). Works at collection time AND after collection: if the test had
  // already advanced out of Collection (e.g. a second urine is needed an hour
  // later), it is reopened to PENDING so the new sample re-enters the collection
  // queue — this blocks result finalisation/verification until it is collected or
  // cancelled. Entered results and existing samples are preserved. A verified
  // test is refused (its report is released; amend it instead), never mutated.
  async addSamples(tenantId: string, itemId: string, dto: AddSamplesDto, actorId: string) {
    const item = await this.getItem(tenantId, itemId);
    if (item.cancelledAt) throw new BadRequestException('Test is cancelled');
    if (item.status === WorkflowStatus.VERIFIED)
      throw new BadRequestException(
        'Cannot add a sample to a verified test — its report is released. Raise an amendment instead.',
      );

    // Normalise to the predefined style (UPPER_SNAKE) so labels render uniformly.
    const types = dto.sampleTypes
      .map((t) => t.trim().toUpperCase().replace(/\s+/g, '_'))
      .filter((t) => t.length > 0);
    if (types.length === 0) throw new BadRequestException('Provide at least one sample type');

    await this.ensureSamples(tenantId, itemId); // materialise predefined rows first
    await this.createSamples(tenantId, itemId, item.masterTestId, types);

    // Reopen to Collection if it had already moved on, so the new sample gets
    // collected (results already entered stay on the row untouched).
    const reopened = item.status !== WorkflowStatus.PENDING;
    if (reopened) {
      await this.prisma.invoiceItem.update({ where: { id: itemId }, data: { status: WorkflowStatus.PENDING } });
    }

    await this.audit.log({
      userId: actorId,
      tenantId,
      action: 'SAMPLE_ADD',
      entity: 'InvoiceItem',
      entityId: itemId,
      meta: {
        sampleTypes: types,
        reason: dto.reason ?? null,
        fromStatus: item.status,
        toStatus: reopened ? WorkflowStatus.PENDING : item.status,
        invoiceId: item.invoice.id,
      },
    });
    return this.itemRow(itemId);
  }

  // Send a test back to Collection (e.g. sample rejected, or a re-draw needed)
  // without losing entered results or existing samples. A verified test is
  // refused. The item re-enters the collection queue (PENDING); verification and
  // report finalisation reopen until it is collected and resulted again.
  async sendBack(tenantId: string, itemId: string, dto: SendBackDto, actorId: string) {
    const item = await this.getItem(tenantId, itemId);
    if (item.cancelledAt) throw new BadRequestException('Test is cancelled');
    if (item.status === WorkflowStatus.VERIFIED)
      throw new BadRequestException(
        'Cannot send a verified test back — its report is released. Raise an amendment instead.',
      );
    if (item.status === WorkflowStatus.PENDING)
      throw new BadRequestException('Test is already in Collection');

    await this.prisma.invoiceItem.update({ where: { id: itemId }, data: { status: WorkflowStatus.PENDING } });
    await this.audit.log({
      userId: actorId,
      tenantId,
      action: 'WORKFLOW_SEND_BACK',
      entity: 'InvoiceItem',
      entityId: itemId,
      meta: { reason: dto.reason, fromStatus: item.status, toStatus: WorkflowStatus.PENDING, invoiceId: item.invoice.id },
    });
    return this.itemRow(itemId);
  }

  // Items ready for result entry (TECHNICIAN worklist). Includes COLLECTED
  // (all samples in) plus the legacy RECEIVED/IN_PROGRESS states.
  async resultWorklist(tenantId: string, page?: number, limit?: number) {
    const where: Prisma.InvoiceItemWhereInput = {
      invoice: { tenantId },
      status: { in: [WorkflowStatus.COLLECTED, WorkflowStatus.RECEIVED, WorkflowStatus.IN_PROGRESS] },
      cancelledAt: null,
    };
    const [total, items] = await Promise.all([
      this.prisma.invoiceItem.count({ where }),
      this.prisma.invoiceItem.findMany({
        where,
        include: {
          invoice: { select: { number: true, visitNumber: true, createdAt: true, patient: { select: { name: true, age: true, gender: true, pregnant: true } } } },
          masterTest: {
            select: {
              unit: true,
              refRangeLow: true,
              refRangeHigh: true,
              refRangeText: true,
              parameters: { where: { isActive: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true, unit: true, resultType: true, refLow: true, refHigh: true, refText: true } },
            },
          },
          paramResults: { orderBy: { sortOrder: 'asc' } },
          samples: { orderBy: { createdAt: 'asc' }, include: { collectedBy: { select: { name: true } }, container: true } },
        },
        orderBy: { invoice: { createdAt: 'asc' } },
        ...(limit ? { skip: ((page ?? 1) - 1) * limit, take: limit } : {}),
      }),
    ]);
    return { items, total };
  }

  // Items awaiting verification (PATHOLOGIST worklist).
  async verifyQueue(tenantId: string, page?: number, limit?: number) {
    const where: Prisma.InvoiceItemWhereInput = { invoice: { tenantId }, status: WorkflowStatus.RESULTED, cancelledAt: null };
    const [total, items] = await Promise.all([
      this.prisma.invoiceItem.count({ where }),
      this.prisma.invoiceItem.findMany({
        where,
        include: {
          invoice: { select: { number: true, visitNumber: true, patient: { select: { name: true, age: true, gender: true, pregnant: true } } } },
          enteredBy: { select: { name: true } },
          masterTest: { select: { unit: true } },
          paramResults: { orderBy: { sortOrder: 'asc' } },
          samples: { orderBy: { createdAt: 'asc' }, include: { collectedBy: { select: { name: true } }, container: true } },
        },
        orderBy: { enteredAt: 'asc' },
        ...(limit ? { skip: ((page ?? 1) - 1) * limit, take: limit } : {}),
      }),
    ]);
    return { items, total };
  }

  private async transition(tenantId: string, itemId: string, to: WorkflowStatus, actorId: string, from: WorkflowStatus[]) {
    const item = await this.getItem(tenantId, itemId);
    if (!from.includes(item.status)) {
      throw new BadRequestException(`Cannot move item from ${item.status} to ${to}`);
    }
    const updated = await this.prisma.invoiceItem.update({ where: { id: itemId }, data: { status: to } });
    await this.audit.log({
      userId: actorId,
      tenantId,
      action: `WORKFLOW_${to}`,
      entity: 'InvoiceItem',
      entityId: itemId,
    });
    return updated;
  }

  // Legacy item-level collect (mobile / offline queue): collects ALL of the
  // item's required samples at once. Idempotent and serial-assigning.
  async collect(tenantId: string, itemId: string, dto: CollectDto, actorId: string) {
    const item = await this.getItem(tenantId, itemId);

    if (item.status !== WorkflowStatus.PENDING) {
      return { ...item, idempotent: true };
    }

    await this.ensureSamples(tenantId, itemId);
    const when = dto.collectedAt ? new Date(dto.collectedAt) : new Date();
    const pending = await this.prisma.sample.findMany({ where: { invoiceItemId: itemId, collected: false } });
    for (const s of pending) {
      const serial = await this.nextSerial(tenantId, when);
      await this.prisma.sample.update({
        where: { id: s.id },
        data: { collected: true, collectedAt: when, collectedById: actorId, condition: dto.sampleCondition, remarks: dto.remarks, serial },
      });
    }

    const updated = await this.prisma.invoiceItem.update({
      where: { id: itemId },
      data: {
        status: WorkflowStatus.COLLECTED,
        barcode: dto.barcode,
        sampleCondition: dto.sampleCondition,
        collectionRemarks: dto.remarks,
        gpsLat: dto.gpsLat,
        gpsLng: dto.gpsLng,
        collectedAt: when,
      },
    });
    await this.audit.log({
      userId: actorId,
      tenantId,
      action: 'WORKFLOW_COLLECTED',
      entity: 'InvoiceItem',
      entityId: itemId,
      meta: { barcode: dto.barcode ?? null },
    });
    return { ...updated, idempotent: false };
  }

  receive(tenantId: string, itemId: string, actorId: string) {
    return this.transition(tenantId, itemId, WorkflowStatus.RECEIVED, actorId, [WorkflowStatus.COLLECTED]);
  }

  // Enter a result. Single-value tests send resultValue; multi-parameter tests
  // send parameters[]. H/L (and critical HH/LL) flags and the applied reference
  // range are ALWAYS computed server-side from the patient's demographics (item
  // 4) and snapshotted, so result entry, verification and the report agree.
  async enterResult(tenantId: string, itemId: string, dto: EnterResultDto, actorId: string) {
    const item = await this.prisma.invoiceItem.findFirst({
      where: { id: itemId, invoice: { tenantId } },
      include: {
        invoice: { select: { patient: { select: { gender: true, age: true, pregnant: true } } } },
        masterTest: { select: { unit: true, refRangeLow: true, refRangeHigh: true, refRangeText: true } },
      },
    });
    if (!item) throw new NotFoundException('Test item not found');
    const allowed: WorkflowStatus[] = [
      WorkflowStatus.COLLECTED,
      WorkflowStatus.RECEIVED,
      WorkflowStatus.IN_PROGRESS,
      WorkflowStatus.RESULTED,
    ];
    if (!allowed.includes(item.status)) {
      throw new BadRequestException('Sample must be collected before entering results');
    }

    const p = item.invoice.patient;
    const demo = { gender: p.gender, age: p.age, pregnant: p.pregnant };
    const hasParams = Array.isArray(dto.parameters) && dto.parameters.length > 0;

    if (hasParams) {
      // Per-parameter: resolve + flag each against its reference ranges, snapshot.
      const defs = await this.prisma.testParameter.findMany({ where: { masterTestId: item.masterTestId } });
      const byId = new Map(defs.map((d) => [d.id, d]));
      const rows = [] as Prisma.InvoiceItemResultCreateManyInput[];
      for (let i = 0; i < dto.parameters!.length; i++) {
        const pr = dto.parameters![i];
        const def = pr.parameterId ? byId.get(pr.parameterId) : undefined;
        const legacy = def ? { refLow: def.refLow, refHigh: def.refHigh, refText: def.refText } : undefined;
        const value = pr.value ?? null;
        const { range, flag } = pr.parameterId
          ? await this.ranges.applyForParameter(pr.parameterId, value, demo, legacy)
          : { range: { refLow: null, refHigh: null, criticalLow: null, criticalHigh: null, refText: null, display: null }, flag: null };
        rows.push({
          invoiceItemId: itemId,
          parameterId: pr.parameterId ?? null,
          name: pr.name,
          value,
          unit: pr.unit ?? def?.unit ?? null,
          refRange: range.display,
          refLow: range.refLow,
          refHigh: range.refHigh,
          criticalLow: range.criticalLow,
          criticalHigh: range.criticalHigh,
          flag,
          note: pr.note ?? null,
          sortOrder: i,
        });
      }
      const anyAbnormal = rows.some((r) => this.ranges.isAbnormal(r.flag ?? null));
      await this.prisma.$transaction([
        this.prisma.invoiceItemResult.deleteMany({ where: { invoiceItemId: itemId } }),
        this.prisma.invoiceItemResult.createMany({ data: rows }),
        this.prisma.invoiceItem.update({
          where: { id: itemId },
          // Clear the single-value columns so the report reads paramResults.
          data: {
            resultValue: null,
            resultUnit: null,
            refRange: null,
            resultFlag: anyAbnormal ? 'H' : 'N', // summary marker only
            resultNote: dto.resultNote ?? null,
            status: WorkflowStatus.RESULTED,
            enteredById: actorId,
            enteredAt: new Date(),
          },
        }),
      ]);
    } else {
      // Single value: resolve + flag against the master test's ranges.
      const value = dto.resultValue ?? null;
      const legacy = { refLow: item.masterTest.refRangeLow, refHigh: item.masterTest.refRangeHigh, refText: item.masterTest.refRangeText };
      const { range, flag } = await this.ranges.applyForMasterTest(item.masterTestId, value, demo, legacy);
      await this.prisma.$transaction([
        this.prisma.invoiceItemResult.deleteMany({ where: { invoiceItemId: itemId } }),
        this.prisma.invoiceItem.update({
          where: { id: itemId },
          data: {
            resultValue: value,
            resultUnit: dto.resultUnit ?? item.masterTest.unit ?? null,
            refRange: range.display ?? dto.refRange ?? null,
            resultFlag: flag ?? dto.resultFlag ?? null,
            resultNote: dto.resultNote ?? null,
            status: WorkflowStatus.RESULTED,
            enteredById: actorId,
            enteredAt: new Date(),
          },
        }),
      ]);
    }

    await this.audit.log({ userId: actorId, tenantId, action: 'RESULT_ENTER', entity: 'InvoiceItem', entityId: itemId, meta: { multiParameter: hasParams } });
    return this.prisma.invoiceItem.findUnique({ where: { id: itemId }, include: { paramResults: { orderBy: { sortOrder: 'asc' } } } });
  }

  async verify(tenantId: string, itemId: string, actorId: string) {
    const item = await this.getItem(tenantId, itemId);
    if (item.status !== WorkflowStatus.RESULTED) {
      throw new BadRequestException('Only resulted items can be verified');
    }
    const updated = await this.prisma.invoiceItem.update({
      where: { id: itemId },
      data: { status: WorkflowStatus.VERIFIED, verifiedById: actorId, verifiedAt: new Date() },
    });
    // The report comes into existence at the first verification — mint its REP id
    // now (independent of payment/invoice). ponytail: concurrent first-verifies of
    // the same visit may skip a REP seq; last write wins, still unique.
    await this.ensureReportNumber(tenantId, item.invoice.id, item.invoice.reportNumber);
    await this.audit.log({ userId: actorId, tenantId, action: 'RESULT_VERIFY', entity: 'InvoiceItem', entityId: itemId });
    return updated;
  }

  private async ensureReportNumber(tenantId: string, invoiceId: string, existing: string | null) {
    if (existing) return;
    const labNumber = await this.numbers.labNumberFor(tenantId);
    const reportNumber = await this.numbers.assign('REPORT', tenantId, labNumber);
    await this.prisma.invoice.updateMany({ where: { id: invoiceId, reportNumber: null }, data: { reportNumber } });
  }
}
