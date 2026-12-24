import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateCategoryDto, CreateMasterTestDto, SetTenantTestDto, UpdateMasterTestDto } from './dto';

@Injectable()
export class MasterTestsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  // ---- Global library (Super Admin) ----

  listCategories() {
    return this.prisma.testCategory.findMany({ orderBy: { name: 'asc' } });
  }

  async createCategory(dto: CreateCategoryDto) {
    const exists = await this.prisma.testCategory.findUnique({ where: { name: dto.name } });
    if (exists) throw new ConflictException('Category already exists');
    return this.prisma.testCategory.create({ data: { name: dto.name } });
  }

  listMasterTests() {
    return this.prisma.masterTest.findMany({
      orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }],
      include: { category: { select: { name: true } } },
    });
  }

  async createMasterTest(dto: CreateMasterTestDto, actorId: string) {
    const code = dto.code.toUpperCase();
    const dup = await this.prisma.masterTest.findUnique({ where: { code } });
    if (dup) throw new ConflictException(`Test code "${code}" already exists`);
    const test = await this.prisma.masterTest.create({ data: { ...dto, code } });
    await this.audit.log({ userId: actorId, action: 'MASTERTEST_CREATE', entity: 'MasterTest', entityId: test.id });
    return test;
  }

  async updateMasterTest(id: string, dto: UpdateMasterTestDto, actorId: string) {
    const exists = await this.prisma.masterTest.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException('Test not found');
    const test = await this.prisma.masterTest.update({ where: { id }, data: dto });
    await this.audit.log({ userId: actorId, action: 'MASTERTEST_UPDATE', entity: 'MasterTest', entityId: id });
    return test;
  }

  // ---- Tenant catalog (ADMIN) ----

  // Every active master test, annotated with this tenant's enabled flag + price.
  async catalogForTenant(tenantId: string) {
    const [masters, tenantTests] = await Promise.all([
      this.prisma.masterTest.findMany({
        where: { active: true },
        orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }],
        include: { category: { select: { name: true } } },
      }),
      this.prisma.tenantTest.findMany({ where: { tenantId } }),
    ]);
    const byMaster = new Map(tenantTests.map((t) => [t.masterTestId, t]));
    return masters.map((m) => {
      const tt = byMaster.get(m.id);
      return {
        masterTestId: m.id,
        code: m.code,
        name: m.name,
        category: m.category.name,
        sampleType: m.sampleType,
        basePrice: m.basePrice,
        enabled: tt?.enabled ?? false,
        price: tt?.price ?? m.basePrice,
      };
    });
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
      unit: r.masterTest.unit,
      refRangeLow: r.masterTest.refRangeLow,
      refRangeHigh: r.masterTest.refRangeHigh,
      refRangeText: r.masterTest.refRangeText,
      price: r.price,
    }));
  }
}
