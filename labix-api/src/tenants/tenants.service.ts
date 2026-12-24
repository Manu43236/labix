import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateTenantDto, UpdateTenantDto } from './dto';

@Injectable()
export class TenantsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  // Creates tenant + its first Admin atomically. A tenant can never exist
  // without at least one Admin — the whole thing rolls back otherwise.
  async create(dto: CreateTenantDto, actorId: string) {
    if (!dto.admin) throw new BadRequestException('A tenant Admin (mobile + PIN) is required');
    const code = dto.code.toUpperCase();

    // All-zero codes are reserved by the platform and can never belong to a tenant.
    if (/^0+$/.test(code)) throw new BadRequestException('Invalid lab code');

    const existing = await this.prisma.tenant.findUnique({ where: { code } });
    if (existing) throw new ConflictException(`Lab code "${code}" is already taken`);

    const pinHash = await bcrypt.hash(dto.admin.pin, 10);

    const tenant = await this.prisma.$transaction(async (tx) => {
      const t = await tx.tenant.create({
        data: {
          name: dto.name,
          code,
          phone: dto.phone,
          email: dto.email,
          address: dto.address,
          city: dto.city,
        },
      });
      await tx.user.create({
        data: {
          tenantId: t.id,
          name: dto.admin.name,
          role: Role.ADMIN,
          mobile: dto.admin.mobile,
          pinHash,
        },
      });
      return t;
    });

    await this.audit.log({
      userId: actorId,
      tenantId: tenant.id,
      action: 'TENANT_CREATE',
      entity: 'Tenant',
      entityId: tenant.id,
      meta: { code, admin: dto.admin.mobile },
    });
    return this.findOne(tenant.id);
  }

  async findAll() {
    const tenants = await this.prisma.tenant.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { users: true, patients: true, invoices: true } } },
    });
    return tenants;
  }

  async findOne(id: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
      include: {
        users: {
          where: { role: { not: Role.SUPER_ADMIN } },
          select: { id: true, name: true, role: true, mobile: true, active: true },
          orderBy: { createdAt: 'asc' },
        },
        _count: { select: { patients: true, invoices: true, tenantTests: true } },
      },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');
    return tenant;
  }

  async update(id: string, dto: UpdateTenantDto, actorId: string) {
    await this.findOne(id);
    const tenant = await this.prisma.tenant.update({ where: { id }, data: dto });
    await this.audit.log({
      userId: actorId,
      tenantId: id,
      action: 'TENANT_UPDATE',
      entity: 'Tenant',
      entityId: id,
      meta: dto,
    });
    return tenant;
  }

  async setActive(id: string, active: boolean, actorId: string) {
    return this.update(id, { active }, actorId);
  }
}
