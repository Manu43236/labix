import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateCategoryDto, CreateMasterTestDto, SetTenantTestDto, UpdateMasterTestDto, UpsertLabTestDto } from './dto';

@Injectable()
export class MasterTestsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  // Required sample types: explicit list if set, else the legacy single sample.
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

  // Serialise a sample-types list for storage; falls back to the single sample.
  private serializeSampleTypes(dto: { sampleTypes?: string[]; sampleType?: string }): string | null {
    const list = dto.sampleTypes?.length ? dto.sampleTypes : dto.sampleType ? [dto.sampleType] : [];
    return list.length ? JSON.stringify(list.map((s) => String(s).trim()).filter(Boolean)) : null;
  }

  // ---- Global library (Super Admin) ----

  listCategories() {
    return this.prisma.testCategory.findMany({ orderBy: { name: 'asc' } });
  }

  async createCategory(dto: CreateCategoryDto) {
    const exists = await this.prisma.testCategory.findFirst({ where: { name: dto.name, tenantId: null } });
    if (exists) throw new ConflictException('Category already exists');
    return this.prisma.testCategory.create({ data: { name: dto.name } });
  }

  async listMasterTests(search?: string, page?: number, limit?: number) {
    const where: Prisma.MasterTestWhereInput = search
      ? { OR: [{ name: { contains: search } }, { code: { contains: search } }] }
      : {};
    const [total, items] = await Promise.all([
      this.prisma.masterTest.count({ where }),
      this.prisma.masterTest.findMany({
        where,
        orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }],
        include: { category: { select: { name: true } }, parameters: { orderBy: { sortOrder: 'asc' } } },
        ...(limit ? { skip: ((page ?? 1) - 1) * limit, take: limit } : {}),
      }),
    ]);
    return { items, total };
  }

  async createMasterTest(dto: CreateMasterTestDto, actorId: string) {
    const code = dto.code.toUpperCase();
    const dup = await this.prisma.masterTest.findFirst({ where: { code, tenantId: null } });
    if (dup) throw new ConflictException(`Test code "${code}" already exists`);
    const test = await this.prisma.masterTest.create({ data: { ...dto, code, sampleTypes: this.serializeSampleTypes(dto) } });
    await this.audit.log({ userId: actorId, action: 'MASTERTEST_CREATE', entity: 'MasterTest', entityId: test.id });
    return test;
  }

  async updateMasterTest(id: string, dto: UpdateMasterTestDto, actorId: string) {
    const exists = await this.prisma.masterTest.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException('Test not found');
    const { sampleTypes, ...rest } = dto;
    const test = await this.prisma.masterTest.update({
      where: { id },
      data: { ...rest, ...(sampleTypes ? { sampleTypes: this.serializeSampleTypes({ sampleTypes }) } : {}) },
    });
    await this.audit.log({ userId: actorId, action: 'MASTERTEST_UPDATE', entity: 'MasterTest', entityId: id });
    return test;
  }

  // ---- Tenant catalog (ADMIN) ----

  // Every active master test, annotated with this tenant's enabled flag + price.
  // Filtering (search / category / source / enabled-only) and pagination are
  // applied server-side so Next/Prev fetch the right page.
  async catalogForTenant(
    tenantId: string,
    opts: { search?: string; category?: string; source?: string; enabledOnly?: boolean; page?: number; limit?: number } = {},
  ) {
    const and: Prisma.MasterTestWhereInput[] = [{ active: true }];
    if (opts.source === 'OWN') and.push({ tenantId });
    else if (opts.source === 'LIB') and.push({ tenantId: null });
    else and.push({ OR: [{ tenantId: null }, { tenantId }] });
    if (opts.search) and.push({ OR: [{ name: { contains: opts.search } }, { code: { contains: opts.search } }] });
    if (opts.category && opts.category !== 'ALL') and.push({ category: { name: opts.category } });
    if (opts.enabledOnly) and.push({ tenantTests: { some: { tenantId, enabled: true } } });
    const where: Prisma.MasterTestWhereInput = { AND: and };

    const { page, limit } = opts;
    const [total, masters, tenantTests] = await Promise.all([
      this.prisma.masterTest.count({ where }),
      this.prisma.masterTest.findMany({
        where,
        orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }],
        include: { category: { select: { name: true } }, parameters: { orderBy: { sortOrder: 'asc' } } },
        ...(limit ? { skip: ((page ?? 1) - 1) * limit, take: limit } : {}),
      }),
      this.prisma.tenantTest.findMany({ where: { tenantId } }),
    ]);
    const byMaster = new Map(tenantTests.map((t) => [t.masterTestId, t]));
    const items = masters.map((m) => {
      const tt = byMaster.get(m.id);
      return {
        masterTestId: m.id,
        code: m.code,
        name: m.name,
        category: m.category.name,
        sampleType: m.sampleType,
        sampleTypes: this.parseSampleTypes(m),
        basePrice: m.basePrice, categoryId: m.categoryId, unit: m.unit, method: m.method, refLow: m.refRangeLow, refHigh: m.refRangeHigh, refText: m.refRangeText, tatHours: m.tatHours, fastingRequired: m.fastingRequired, preparation: m.preparation, description: m.description, isOwnTest: m.tenantId === tenantId, parameters: m.parameters,
        enabled: tt?.enabled ?? false,
        price: tt?.price ?? m.basePrice,
      };
    });
    return { items, total };
  }

  async setTenantTest(tenantId: string, masterTestId: string, dto: SetTenantTestDto, actorId: string) {
    const master = await this.prisma.masterTest.findUnique({ where: { id: masterTestId } });
    if (!master) throw new NotFoundException('Test not found');

    const result = await this.prisma.tenantTest.upsert({
      where: { tenantId_masterTestId: { tenantId, masterTestId } },
      create: { tenantId, masterTestId, enabled: dto.enabled, price: dto.price },
      update: { enabled: dto.enabled, price: dto.price },
    });
    await this.audit.log({
      userId: actorId,
      tenantId,
      action: 'TENANTTEST_SET',
      entity: 'TenantTest',
      entityId: result.id,
      meta: { masterTestId, enabled: dto.enabled, price: dto.price },
    });
    return result;
  }

  // Enabled tests only — the pick-list used when building an invoice.
  async enabledForTenant(tenantId: string) {
    const rows = await this.prisma.tenantTest.findMany({
      where: { tenantId, enabled: true, masterTest: { active: true } },
      include: { masterTest: { include: { category: { select: { name: true } } } } },
      orderBy: { masterTest: { name: 'asc' } },
    });
    return rows.map((r) => ({
      masterTestId: r.masterTestId,
      code: r.masterTest.code,
      name: r.masterTest.name,
      category: r.masterTest.category.name,
      sampleType: r.masterTest.sampleType,
      sampleTypes: this.parseSampleTypes(r.masterTest),
      unit: r.masterTest.unit,
      refRangeLow: r.masterTest.refRangeLow,
      refRangeHigh: r.masterTest.refRangeHigh,
      refRangeText: r.masterTest.refRangeText,
      price: r.price,
    }));
  }
  async listLabCategories(tenantId: string) {
        return this.prisma.testCategory.findMany({ where: { OR: [{ tenantId: null }, { tenantId }] }, orderBy: { name: "asc" } });
  }

  async createLabCategory(tenantId: string, actorId: string, dto: CreateCategoryDto) {
        const existing = await this.prisma.testCategory.findFirst({ where: { name: dto.name, OR: [{ tenantId: null }, { tenantId }] } });
    if (existing) throw new ConflictException("Category already exists");
    const created = await this.prisma.testCategory.create({ data: { name: dto.name, tenantId } });
    await this.audit.log({ action: "CREATE", entity: "TestCategory", entityId: created.id, userId: actorId, tenantId, meta: { after: created } });
    return created;
  }

  private parameterData(dto: UpsertLabTestDto) {
    return (dto.parameters ?? []).filter((p) => p.name.trim()).map((p, i) => ({ name: p.name.trim(), code: p.code?.trim() || null, resultType: ["NUMBER", "TEXT", "CHOICE"].includes(p.resultType ?? "") ? p.resultType! : "NUMBER", unit: p.unit?.trim() || null, refLow: p.refLow ?? null, refHigh: p.refHigh ?? null, refText: p.refText?.trim() || null, options: p.options?.trim() || null, sortOrder: i }));
  }

  private async validateLabTest(tenantId: string, dto: UpsertLabTestDto, excludeId?: string) {
    const category = await this.prisma.testCategory.findFirst({ where: { id: dto.categoryId, OR: [{ tenantId: null }, { tenantId }] } });
    if (!category) throw new NotFoundException("Category not found");
    const code = dto.code.trim().toUpperCase();
    const dup = await this.prisma.masterTest.findFirst({ where: { code, OR: [{ tenantId: null }, { tenantId }], ...(excludeId ? { id: { not: excludeId } } : {}) } });
    if (dup) throw new ConflictException("A test with this code already exists");
    return code;
  }

  async createLabTest(tenantId: string, actorId: string, dto: UpsertLabTestDto) {
        const code = await this.validateLabTest(tenantId, dto);
    const created = await this.prisma.masterTest.create({ data: { code, name: dto.name.trim(), categoryId: dto.categoryId, tenantId, sampleType: dto.sampleType, sampleTypes: this.serializeSampleTypes(dto), unit: dto.unit?.trim() || null, method: dto.method?.trim() || null, basePrice: dto.basePrice, tatHours: dto.tatHours ?? null, fastingRequired: dto.fastingRequired ?? false, preparation: dto.preparation?.trim() || null, description: dto.description?.trim() || null, active: dto.isActive ?? true, parameters: { create: this.parameterData(dto) } }, include: { category: { select: { name: true } }, parameters: { orderBy: { sortOrder: "asc" } } } });
    await this.prisma.tenantTest.upsert({ where: { tenantId_masterTestId: { tenantId, masterTestId: created.id } }, create: { tenantId, masterTestId: created.id, enabled: true, price: dto.basePrice }, update: { enabled: true, price: dto.basePrice } });
    await this.audit.log({ action: "CREATE", entity: "MasterTest", entityId: created.id, userId: actorId, tenantId, meta: { after: created } });
    return created;
  }

  async updateLabTest(tenantId: string, actorId: string, id: string, dto: UpsertLabTestDto) {
        const existing = await this.prisma.masterTest.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException("Lab test not found");
    const code = await this.validateLabTest(tenantId, dto, id);
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.testParameter.deleteMany({ where: { masterTestId: id } });
      return tx.masterTest.update({ where: { id }, data: { code, name: dto.name.trim(), categoryId: dto.categoryId, sampleType: dto.sampleType, sampleTypes: this.serializeSampleTypes(dto), unit: dto.unit?.trim() || null, method: dto.method?.trim() || null, basePrice: dto.basePrice, tatHours: dto.tatHours ?? null, fastingRequired: dto.fastingRequired ?? false, preparation: dto.preparation?.trim() || null, description: dto.description?.trim() || null, active: dto.isActive ?? true, parameters: { create: this.parameterData(dto) } }, include: { category: { select: { name: true } }, parameters: { orderBy: { sortOrder: "asc" } } } });
    });
    await this.audit.log({ action: "UPDATE", entity: "MasterTest", entityId: id, userId: actorId, tenantId, meta: { before: existing, after: updated } });
    return updated;
  }

  async deleteLabTest(tenantId: string, actorId: string, id: string) {
        const existing = await this.prisma.masterTest.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException("Lab test not found");
    await this.prisma.masterTest.update({ where: { id }, data: { active: false } });
    await this.prisma.tenantTest.updateMany({ where: { tenantId, masterTestId: id }, data: { enabled: false } });
    await this.audit.log({ action: "DELETE", entity: "MasterTest", entityId: id, userId: actorId, tenantId, meta: { before: existing } });
    return { ok: true };
  }
}
