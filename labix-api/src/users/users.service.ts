import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ALLOWED_STAFF_ROLES, CreateUserDto, UpdateUserDto } from './dto';

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  private assertStaffRole(role: Role) {
    if (!ALLOWED_STAFF_ROLES.includes(role)) {
      throw new BadRequestException('Invalid staff role');
    }
  }

  async create(tenantId: string, dto: CreateUserDto, actorId: string) {
    this.assertStaffRole(dto.role);

    const dup = await this.prisma.user.findFirst({ where: { tenantId, mobile: dto.mobile } });
    if (dup) throw new ConflictException('A user with this mobile already exists in this lab');

    const pinHash = await bcrypt.hash(dto.pin, 10);
    const user = await this.prisma.user.create({
      data: { tenantId, name: dto.name, role: dto.role, mobile: dto.mobile, pinHash },
      select: { id: true, name: true, role: true, mobile: true, active: true },
    });
    await this.audit.log({ userId: actorId, tenantId, action: 'USER_CREATE', entity: 'User', entityId: user.id });
    return user;
  }

  async findAll(tenantId: string, page?: number, limit?: number) {
    const where: Prisma.UserWhereInput = { tenantId, role: { not: Role.SUPER_ADMIN } };
    const [total, items] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select: { id: true, name: true, role: true, mobile: true, active: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
        ...(limit ? { skip: ((page ?? 1) - 1) * limit, take: limit } : {}),
      }),
    ]);
    return { items, total };
  }

  private async getOwned(tenantId: string, id: string) {
    const user = await this.prisma.user.findFirst({ where: { id, tenantId } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async update(tenantId: string, id: string, dto: UpdateUserDto, actorId: string) {
    const user = await this.getOwned(tenantId, id);
    if (dto.role) this.assertStaffRole(dto.role);

    // Protect the last active admin: block demotion or deactivation.
    const losingAdmin =
      user.role === Role.ADMIN &&
      ((dto.role && dto.role !== Role.ADMIN) || dto.active === false);
    if (losingAdmin) {
      const activeAdmins = await this.prisma.user.count({
        where: { tenantId, role: Role.ADMIN, active: true },
      });
      if (activeAdmins <= 1) {
        throw new BadRequestException('A lab must keep at least one active Admin');
      }
    }

    const data: Record<string, unknown> = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.role !== undefined) data.role = dto.role;
    if (dto.active !== undefined) data.active = dto.active;
    if (dto.pin !== undefined) data.pinHash = await bcrypt.hash(dto.pin, 10);

    const updated = await this.prisma.user.update({
      where: { id },
      data,
      select: { id: true, name: true, role: true, mobile: true, active: true },
    });
    await this.audit.log({ userId: actorId, tenantId, action: 'USER_UPDATE', entity: 'User', entityId: id });
    return updated;
  }
}
