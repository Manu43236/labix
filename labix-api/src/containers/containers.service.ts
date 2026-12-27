import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Container, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { SetTenantContainerDto, SetTestContainerOverrideDto, SetTestContainersDto, UpsertContainerDto } from './dto';

// Shape the UI consumes everywhere a container is shown (lists, pickers,
// checklists). Keep keys stable — mobile and web both read this.
export interface ContainerView {
  id: string;
  name: string;
  category: string | null;
  sampleType: string;
  capColour: string | null;
  additive: string | null;
  volume: string | null;
  sterile: boolean;
  active: boolean;
  isGlobal: boolean; // true = standard library (not editable by labs)
  enabled: boolean; // enabled for the current lab
}

// One consolidated container required for a visit's selected tests.
export interface ContainerSummaryRow {
  containerId: string | null; // null = no mapped container; fall back to sampleType
  name: string;
  sampleType: string;
  capColour: string | null;
  additive: string | null;
  volume: string | null;
  sterile: boolean;
  quantity: number; // physical draws needed (shared containers count once)
  tests: Array<{ masterTestId: string; testName: string }>;
}

@Injectable()
export class ContainersService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  private parseSampleTypes(m: { sampleType: string; sampleTypes: string | null }): string[] {
    if (m.sampleTypes) {
      try {
        const parsed = JSON.parse(m.sampleTypes);
        if (Array.isArray(parsed) && parsed.length) return parsed.map((s) => String(s));
      } catch {
        /* ignore */
      }
    }
    return [m.sampleType];
  }

  private toView(c: Container, enabled: boolean): ContainerView {
    return {
      id: c.id,
      name: c.name,
      category: c.category,
      sampleType: c.sampleType,
      capColour: c.capColour,
      additive: c.additive,
      volume: c.volume,
      sterile: c.sterile,
      active: c.active,
      isGlobal: c.tenantId === null,
      enabled,
    };
  }

  // ---- Global standard library (Super Admin) ----

  async listLibrary(search?: string) {
    const where: Prisma.ContainerWhereInput = {
      tenantId: null,
      ...(search ? { OR: [{ name: { contains: search } }, { sampleType: { contains: search } }] } : {}),
    };
    const rows = await this.prisma.container.findMany({ where, orderBy: [{ sampleType: 'asc' }, { name: 'asc' }] });
    return rows.map((c) => this.toView(c, c.active));
  }

  async createLibrary(dto: UpsertContainerDto, actorId: string) {
    const dup = await this.prisma.container.findFirst({ where: { tenantId: null, name: dto.name.trim() } });
    if (dup) throw new ConflictException('A standard container with this name already exists');
    const created = await this.prisma.container.create({ data: this.containerData(dto, null) });
    await this.audit.log({ userId: actorId, action: 'CONTAINER_CREATE', entity: 'Container', entityId: created.id, meta: { global: true } });
    return this.toView(created, created.active);
  }

  async updateLibrary(id: string, dto: UpsertContainerDto, actorId: string) {
    const existing = await this.prisma.container.findFirst({ where: { id, tenantId: null } });
    if (!existing) throw new NotFoundException('Standard container not found');
    const updated = await this.prisma.container.update({ where: { id }, data: this.containerData(dto, null) });
    await this.audit.log({ userId: actorId, action: 'CONTAINER_UPDATE', entity: 'Container', entityId: id, meta: { before: existing, after: updated } });
    return this.toView(updated, updated.active);
  }

  private containerData(dto: UpsertContainerDto, tenantId: string | null) {
    return {
      tenantId,
      name: dto.name.trim(),
      sampleType: dto.sampleType.trim().toUpperCase(),
      category: dto.category?.trim() || null,
      capColour: dto.capColour?.trim() || null,
      additive: dto.additive?.trim() || null,
      volume: dto.volume?.trim() || null,
      sterile: dto.sterile ?? false,
      active: dto.active ?? true,
    };
  }

  // ---- Lab view: global (enabled flag) + own custom ----

  // Every container a lab may use: active global rows + the lab's own rows, each
  // annotated with whether it's enabled for this lab.
  async listForTenant(tenantId: string, opts: { enabledOnly?: boolean; search?: string } = {}): Promise<ContainerView[]> {
    const where: Prisma.ContainerWhereInput = {
      OR: [{ tenantId: null, active: true }, { tenantId }],
      ...(opts.search ? { name: { contains: opts.search } } : {}),
    };
    const [rows, overrides] = await Promise.all([
      this.prisma.container.findMany({ where, orderBy: [{ sampleType: 'asc' }, { name: 'asc' }] }),
      this.prisma.tenantContainer.findMany({ where: { tenantId } }),
    ]);
    const disabled = new Map(overrides.map((o) => [o.containerId, o.enabled]));
    const views = rows.map((c) => {
      // Default enabled; a TenantContainer row may flip it. Own containers default enabled too.
      const enabled = disabled.has(c.id) ? disabled.get(c.id)! : true;
      return this.toView(c, enabled);
    });
    return opts.enabledOnly ? views.filter((v) => v.enabled) : views;
  }

  // Lab enables/disables a container (global or its own). Upserts TenantContainer.
  async setTenantContainer(tenantId: string, containerId: string, dto: SetTenantContainerDto, actorId: string) {
    const container = await this.prisma.container.findFirst({ where: { id: containerId, OR: [{ tenantId: null, active: true }, { tenantId }] } });
    if (!container) throw new NotFoundException('Container not found');
    const row = await this.prisma.tenantContainer.upsert({
      where: { tenantId_containerId: { tenantId, containerId } },
      create: { tenantId, containerId, enabled: dto.enabled },
      update: { enabled: dto.enabled },
    });
    await this.audit.log({ userId: actorId, tenantId, action: 'TENANT_CONTAINER_SET', entity: 'TenantContainer', entityId: row.id, meta: { containerId, enabled: dto.enabled } });
    return this.toView(container, dto.enabled);
  }

  async createOwn(tenantId: string, dto: UpsertContainerDto, actorId: string) {
    const dup = await this.prisma.container.findFirst({ where: { tenantId, name: dto.name.trim() } });
    if (dup) throw new ConflictException('A container with this name already exists in your lab');
    const created = await this.prisma.container.create({ data: this.containerData(dto, tenantId) });
    await this.audit.log({ userId: actorId, tenantId, action: 'CONTAINER_CREATE', entity: 'Container', entityId: created.id });
    return this.toView(created, true);
  }

  async updateOwn(tenantId: string, id: string, dto: UpsertContainerDto, actorId: string) {
    const existing = await this.requireOwn(tenantId, id);
    const updated = await this.prisma.container.update({ where: { id }, data: this.containerData(dto, tenantId) });
    await this.audit.log({ userId: actorId, tenantId, action: 'CONTAINER_UPDATE', entity: 'Container', entityId: id, meta: { before: existing } });
    return this.toView(updated, true);
  }

  async deleteOwn(tenantId: string, id: string, actorId: string) {
    await this.requireOwn(tenantId, id);
    // Soft delete: keep the row (samples may reference it) but mark inactive.
    await this.prisma.container.update({ where: { id }, data: { active: false } });
    await this.audit.log({ userId: actorId, tenantId, action: 'CONTAINER_DELETE', entity: 'Container', entityId: id });
    return { ok: true };
  }

  // A lab may only edit/delete its OWN containers — never the standard library.
  private async requireOwn(tenantId: string, id: string): Promise<Container> {
    const c = await this.prisma.container.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Container not found');
    if (c.tenantId === null) throw new ForbiddenException('Standard containers cannot be edited — enable/disable or override instead');
    if (c.tenantId !== tenantId) throw new ForbiddenException('Not your container');
    return c;
  }

  // ---- Test ↔ container mapping ----

  // Containers usable for a test, default first, with the lab override applied
  // and lab-disabled containers filtered out. tenantId null = global view (SA).
  async resolveTestContainers(masterTestId: string, tenantId: string | null): Promise<{ default: ContainerView | null; alternatives: ContainerView[] }> {
    const mappings = await this.prisma.masterTestContainer.findMany({
      where: { masterTestId },
      include: { container: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });

    let override: string | null = null;
    let enabledMap = new Map<string, boolean>();
    if (tenantId) {
      const [ov, tc] = await Promise.all([
        this.prisma.tenantTestContainer.findUnique({ where: { tenantId_masterTestId: { tenantId, masterTestId } } }),
        this.prisma.tenantContainer.findMany({ where: { tenantId } }),
      ]);
      override = ov?.containerId ?? null;
      enabledMap = new Map(tc.map((t) => [t.containerId, t.enabled]));
    }

    const isEnabled = (c: Container) => {
      if (c.tenantId === null && !c.active) return false;
      if (c.tenantId && c.tenantId !== tenantId) return false; // another lab's custom
      return enabledMap.has(c.id) ? enabledMap.get(c.id)! : true;
    };

    const usable = mappings.map((m) => m.container).filter((c) => (tenantId ? isEnabled(c) : c.active));

    // Lab override promotes its container to default (even if it was an alt or
    // not mapped at all — allow a lab to point at any of its enabled containers).
    let defaultContainer: Container | null = null;
    if (override) {
      defaultContainer = usable.find((c) => c.id === override) ?? (await this.prisma.container.findFirst({ where: { id: override } }));
    }
    if (!defaultContainer) defaultContainer = mappings.find((m) => m.isDefault && usable.some((u) => u.id === m.containerId))?.container ?? usable[0] ?? null;

    const alternatives = usable.filter((c) => c.id !== defaultContainer?.id);
    const enabledOf = (c: Container) => (tenantId ? isEnabled(c) : c.active);
    return {
      default: defaultContainer ? this.toView(defaultContainer, enabledOf(defaultContainer)) : null,
      alternatives: alternatives.map((c) => this.toView(c, enabledOf(c))),
    };
  }

  // Super Admin sets a test's containers. First id becomes the default.
  async setTestContainers(masterTestId: string, dto: SetTestContainersDto, actorId: string) {
    const test = await this.prisma.masterTest.findUnique({ where: { id: masterTestId } });
    if (!test) throw new NotFoundException('Test not found');
    const ids = Array.from(new Set(dto.containerIds));
    if (ids.length) {
      const found = await this.prisma.container.count({ where: { id: { in: ids }, tenantId: null } });
      if (found !== ids.length) throw new BadRequestException('One or more containers are invalid or not global');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.masterTestContainer.deleteMany({ where: { masterTestId } });
      await tx.masterTestContainer.createMany({ data: ids.map((containerId, i) => ({ masterTestId, containerId, isDefault: i === 0 })) });
    });
    await this.audit.log({ userId: actorId, action: 'TEST_CONTAINERS_SET', entity: 'MasterTest', entityId: masterTestId, meta: { containerIds: ids } });
    return this.resolveTestContainers(masterTestId, null);
  }

  // Lab overrides (or clears) the default container for a test.
  async setTestContainerOverride(tenantId: string, masterTestId: string, dto: SetTestContainerOverrideDto, actorId: string) {
    const test = await this.prisma.masterTest.findFirst({ where: { id: masterTestId } });
    if (!test) throw new NotFoundException('Test not found');
    if (dto.containerId) {
      const container = await this.prisma.container.findFirst({ where: { id: dto.containerId, OR: [{ tenantId: null, active: true }, { tenantId }] } });
      if (!container) throw new BadRequestException('Override container is invalid or not available to your lab');
      await this.prisma.tenantTestContainer.upsert({
        where: { tenantId_masterTestId: { tenantId, masterTestId } },
        create: { tenantId, masterTestId, containerId: dto.containerId },
        update: { containerId: dto.containerId },
      });
    } else {
      await this.prisma.tenantTestContainer.deleteMany({ where: { tenantId, masterTestId } });
    }
    await this.audit.log({ userId: actorId, tenantId, action: 'TEST_CONTAINER_OVERRIDE', entity: 'MasterTest', entityId: masterTestId, meta: { containerId: dto.containerId ?? null } });
    return this.resolveTestContainers(masterTestId, tenantId);
  }

  // The container to stamp on a sample of `sampleType` for a test, honouring the
  // lab's override/enabled set; falls back to any enabled container of that
  // sample type, else null (collection then shows the bare sample type).
  async containerIdForSample(tenantId: string, masterTestId: string, sampleType: string): Promise<string | null> {
    const { default: def, alternatives } = await this.resolveTestContainers(masterTestId, tenantId);
    const type = sampleType.trim().toUpperCase();
    const all = [def, ...alternatives].filter((c): c is ContainerView => !!c);
    const match = all.find((c) => c.sampleType.toUpperCase() === type);
    if (match) return match.id;
    if (def) return def.id; // single-container test, sampleType label may differ
    const fallback = await this.prisma.container.findFirst({
      where: { sampleType: type, OR: [{ tenantId: null, active: true }, { tenantId }] },
      orderBy: { tenantId: 'desc' }, // prefer the lab's own matching container
    });
    return fallback?.id ?? null;
  }

  // Consolidated containers for a set of tests (Came-for-Test summary). A
  // container shared by several tests counts once (LFT + Lipid = 1 serum tube).
  async summary(tenantId: string, masterTestIds: string[]): Promise<ContainerSummaryRow[]> {
    const ids = Array.from(new Set(masterTestIds));
    const tests = await this.prisma.masterTest.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, sampleType: true, sampleTypes: true },
    });

    // group key -> row
    const groups = new Map<string, ContainerSummaryRow>();
    for (const t of tests) {
      const sampleTypes = this.parseSampleTypes(t);
      // within-test tally so a single test needing two of the same container bumps qty
      const perTest = new Map<string, number>();
      const rowOf = new Map<string, ContainerSummaryRow>();
      for (const st of sampleTypes) {
        const containerId = await this.containerIdForSample(tenantId, t.id, st);
        const key = containerId ?? `TYPE:${st.toUpperCase()}`;
        perTest.set(key, (perTest.get(key) ?? 0) + 1);
        if (!rowOf.has(key)) {
          let row = groups.get(key);
          if (!row) {
            const c = containerId ? await this.prisma.container.findUnique({ where: { id: containerId } }) : null;
            row = {
              containerId,
              name: c?.name ?? st.toUpperCase(),
              sampleType: c?.sampleType ?? st.toUpperCase(),
              capColour: c?.capColour ?? null,
              additive: c?.additive ?? null,
              volume: c?.volume ?? null,
              sterile: c?.sterile ?? false,
              quantity: 1,
              tests: [],
            };
            groups.set(key, row);
          }
          if (!row.tests.some((x) => x.masterTestId === t.id)) row.tests.push({ masterTestId: t.id, testName: t.name });
          rowOf.set(key, row);
        }
      }
      // bump shared quantity to the max any single test needs
      for (const [key, n] of perTest) {
        const row = groups.get(key)!;
        if (n > row.quantity) row.quantity = n;
      }
    }
    return Array.from(groups.values());
  }
}
