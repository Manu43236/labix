import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { randomInt } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NumberService } from '../common/number.service';
import { CreateTenantDto, UpdateTenantDto } from './dto';

const CODE_LENGTH = 6;
const CODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const MAX_CODE_ATTEMPTS = 8;

// Cryptographically random uppercase lab code, e.g. A3K9Q2. Guaranteed to
// contain at least one letter AND one digit — which also rules out all-zeros
// and the reserved 000000 platform code for free.
export function generateLabCode(): string {
  // eslint-disable-next-line no-constant-condition
  while (true) {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    if (/[A-Z]/.test(code) && /[0-9]/.test(code)) return code;
  }
}

function isLabCodeCollision(e: unknown): boolean {
  return (
    e instanceof Prisma.PrismaClientKnownRequestError &&
    e.code === 'P2002' &&
    Array.isArray((e.meta as { target?: string[] })?.target) &&
    ((e.meta as { target: string[] }).target.includes('code') ||
      (e.meta as { target: string[] }).target.some((t) => t.toLowerCase().includes('code')))
  );
}

@Injectable()
export class TenantsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private numbers: NumberService,
  ) {}

  // Creates tenant + its first Admin atomically. A tenant can never exist
  // without at least one Admin — the whole thing rolls back otherwise.
  // The lab code is auto-generated here; clients cannot supply or override it.
  async create(dto: CreateTenantDto, actorId: string) {
    if (!dto.admin) throw new BadRequestException('A tenant Admin (mobile + PIN) is required');

    const pinHash = await bcrypt.hash(dto.admin.pin, 10);

    // Retry on the rare unique-code collision (including concurrent creates,
    // where the DB unique constraint is the source of truth) with a fresh code.
    let tenant;
    for (let attempt = 1; ; attempt++) {
      const code = generateLabCode();
      try {
        tenant = await this.prisma.$transaction(async (tx) => {
          // Assign the lab's permanent running number (01, 02, …) race-safely.
          const labNumber = await this.numbers.nextLabNumber(tx);
          const t = await tx.tenant.create({
            data: {
              name: dto.name,
              code,
              labNumber,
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
          // Enable the shared master library for the new lab by default, priced
          // at each test's base price. Without this a new lab starts with an
          // empty catalogue and no test can be ordered/collected until the admin
          // manually enables them. The admin can still disable/reprice later.
          const library = await tx.masterTest.findMany({
            where: { tenantId: null, active: true },
            select: { id: true, basePrice: true },
          });
          if (library.length > 0) {
            await tx.tenantTest.createMany({
              data: library.map((m) => ({ tenantId: t.id, masterTestId: m.id, enabled: true, price: m.basePrice })),
              skipDuplicates: true,
            });
          }
          return t;
        });
        break;
      } catch (e) {
        if (isLabCodeCollision(e) && attempt < MAX_CODE_ATTEMPTS) continue;
        if (isLabCodeCollision(e)) {
          throw new ConflictException('Could not allocate a unique lab code — please retry');
        }
        throw e;
      }
    }

    await this.audit.log({
      userId: actorId,
      tenantId: tenant.id,
      action: 'TENANT_CREATE',
      entity: 'Tenant',
      entityId: tenant.id,
      meta: { code: tenant.code, admin: dto.admin.mobile },
    });
    return this.findOne(tenant.id);
  }

  async findAll(page?: number, limit?: number) {
    const [total, items] = await Promise.all([
      this.prisma.tenant.count(),
      this.prisma.tenant.findMany({
        orderBy: { createdAt: 'desc' },
        include: { _count: { select: { users: true, patients: true, invoices: true } } },
        ...(limit ? { skip: ((page ?? 1) - 1) * limit, take: limit } : {}),
      }),
    ]);
    return { items, total };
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
    // Lab code is immutable — strip it even if a caller smuggles it past the DTO.
    const { code: _code, ...data } = dto as UpdateTenantDto & { code?: string };
    const tenant = await this.prisma.tenant.update({ where: { id }, data });
    await this.audit.log({
      userId: actorId,
      tenantId: id,
      action: 'TENANT_UPDATE',
      entity: 'Tenant',
      entityId: id,
      meta: data,
    });
    return tenant;
  }

  async setActive(id: string, active: boolean, actorId: string) {
    return this.update(id, { active }, actorId);
  }
}
