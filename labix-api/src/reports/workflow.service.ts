import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, WorkflowStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NumberService } from '../common/number.service';
import { AddSamplesDto, CollectDto, CollectSampleDto, EnterResultDto, SendBackDto } from './dto';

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
  ) {}

  private async getItem(tenantId: string, itemId: string) {
    const item = await this.prisma.invoiceItem.findFirst({
      where: { id: itemId, invoice: { tenantId } },
      include: { invoice: { select: { id: true, number: true, reportNumber: true } } },
    });
    if (!item) throw new NotFoundException('Test item not found');
    return item;
  }

  // Required sample types for a test: the test's sampleTypes list, else its
  // legacy single sampleType.
  private requiredSampleTypes(master: { sampleType: string; sampleTypes: string | null }): string[] {
    if (master.sampleTypes) {
      try {
        const parsed = JSON.parse(master.sampleTypes);
        if (Array.isArray(parsed) && parsed.length) return parsed.map((s) => String(s));
      } catch {
        /* fall through to legacy single */
      }
    }
    return [master.sampleType];
  }

  // Materialise the pending Sample rows for an item from its test's required
  // sample types, if they don't exist yet. Safe for existing orders.
  private async ensureSamples(tenantId: string, itemId: string): Promise<void> {
    const existing = await this.prisma.sample.count({ where: { invoiceItemId: itemId } });
    if (existing > 0) return;
    const item = await this.prisma.invoiceItem.findUnique({
      where: { id: itemId },
      include: { masterTest: { select: { sampleType: true, sampleTypes: true } } },
    });
    if (!item) return;
    await this.createSamples(tenantId, itemId, this.requiredSampleTypes(item.masterTest));
  }

  // Create Sample rows, each with its own collection id (COL-…).
  private async createSamples(tenantId: string, itemId: string, types: string[]): Promise<void> {
    if (types.length === 0) return;
    const labNumber = await this.numbers.labNumberFor(tenantId);
    const data: Array<{ invoiceItemId: string; sampleType: string; number: string }> = [];
    for (const sampleType of types) {
      data.push({ invoiceItemId: itemId, sampleType, number: await this.numbers.assign('SAMPLE', tenantId, labNumber) });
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
          include: { collectedBy: { select: { name: true } } },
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
        },
      });
      await this.audit.log({
        userId: actorId,
        tenantId,
        action: 'SAMPLE_COLLECT',
        entity: 'Sample',
        entityId: sampleId,
        meta: { serial, sampleType: sample.sampleType, itemId },
      });
    }

    // Advance the item when all its samples are collected.
    const remaining = await this.prisma.sample.count({ where: { invoiceItemId: itemId, collected: false } });
    if (remaining === 0 && sample.invoiceItem.status === WorkflowStatus.PENDING) {
      const last = await this.prisma.sample.findFirst({
        where: { invoiceItemId: itemId },
        orderBy: { collectedAt: 'desc' },
      });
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

    return this.itemRow(itemId);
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
    await this.createSamples(tenantId, itemId, types);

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
          invoice: { select: { number: true, visitNumber: true, createdAt: true, patient: { select: { name: true, age: true, gender: true } } } },
          masterTest: { select: { unit: true, refRangeLow: true, refRangeHigh: true, refRangeText: true } },
          samples: { orderBy: { createdAt: 'asc' }, include: { collectedBy: { select: { name: true } } } },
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
          invoice: { select: { number: true, visitNumber: true, patient: { select: { name: true, age: true, gender: true } } } },
          enteredBy: { select: { name: true } },
          samples: { orderBy: { createdAt: 'asc' }, include: { collectedBy: { select: { name: true } } } },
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

  async enterResult(tenantId: string, itemId: string, dto: EnterResultDto, actorId: string) {
    const item = await this.getItem(tenantId, itemId);
    const allowed: WorkflowStatus[] = [
      WorkflowStatus.COLLECTED,
      WorkflowStatus.RECEIVED,
      WorkflowStatus.IN_PROGRESS,
      WorkflowStatus.RESULTED,
    ];
    if (!allowed.includes(item.status)) {
      throw new BadRequestException('Sample must be collected before entering results');
    }
    const updated = await this.prisma.invoiceItem.update({
      where: { id: itemId },
      data: {
        resultValue: dto.resultValue,
        resultUnit: dto.resultUnit,
        refRange: dto.refRange,
        resultFlag: dto.resultFlag,
        resultNote: dto.resultNote,
        status: WorkflowStatus.RESULTED,
        enteredById: actorId,
        enteredAt: new Date(),
      },
    });
    await this.audit.log({ userId: actorId, tenantId, action: 'RESULT_ENTER', entity: 'InvoiceItem', entityId: itemId });
    return updated;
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
