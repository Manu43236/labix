import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Unit } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UpsertUnitDto } from './dto';

@Injectable()
export class UnitsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  // Global units (SA) + this lab's own. activeOnly is the picker default.
  listForTenant(tenantId: string, activeOnly = false) {
    return this.prisma.unit.findMany({
      where: { OR: [{ tenantId: null }, { tenantId }], ...(activeOnly ? { active: true } : {}) },
      orderBy: [{ name: 'asc' }],
    });
  }

  // Super Admin maintains the global unit list.
  listGlobal(activeOnly = false) {
    return this.prisma.unit.findMany({ where: { tenantId: null, ...(activeOnly ? { active: true } : {}) }, orderBy: { name: 'asc' } });
  }

  private async create(tenantId: string | null, dto: UpsertUnitDto, actorId: string) {
    const name = dto.name.trim();
    const dup = await this.prisma.unit.findFirst({ where: { name, tenantId } });
    if (dup) throw new ConflictException('A unit with this name already exists');
    const row = await this.prisma.unit.create({ data: { name, tenantId, active: dto.active ?? true } });
    await this.audit.log({ userId: actorId, tenantId, action: 'UNIT_CREATE', entity: 'Unit', entityId: row.id });
    return row;
  }

  createGlobal(dto: UpsertUnitDto, actorId: string) {
    return this.create(null, dto, actorId);
  }

  createForTenant(tenantId: string, dto: UpsertUnitDto, actorId: string) {
    return this.create(tenantId, dto, actorId);
  }

  // A lab may only edit its own units; SA may edit global ones.
  private async requireScope(id: string, tenantId: string | null): Promise<Unit> {
    const unit = await this.prisma.unit.findUnique({ where: { id } });
    if (!unit) throw new NotFoundException('Unit not found');
    if (unit.tenantId !== tenantId) throw new ForbiddenException('Not allowed to edit this unit');
    return unit;
  }

  async update(id: string, tenantId: string | null, dto: UpsertUnitDto, actorId: string) {
    const existing = await this.requireScope(id, tenantId);
    const name = dto.name.trim();
    if (name !== existing.name) {
      const dup = await this.prisma.unit.findFirst({ where: { name, tenantId, id: { not: id } } });
      if (dup) throw new ConflictException('A unit with this name already exists');
    }
    const row = await this.prisma.unit.update({ where: { id }, data: { name, ...(dto.active != null ? { active: dto.active } : {}) } });
    await this.audit.log({ userId: actorId, tenantId, action: 'UNIT_UPDATE', entity: 'Unit', entityId: id, meta: { before: existing } });
    return row;
  }

  async setActive(id: string, tenantId: string | null, active: boolean, actorId: string) {
    await this.requireScope(id, tenantId);
    const row = await this.prisma.unit.update({ where: { id }, data: { active } });
    await this.audit.log({ userId: actorId, tenantId, action: active ? 'UNIT_ACTIVATE' : 'UNIT_DEACTIVATE', entity: 'Unit', entityId: id });
    return row;
  }
}
