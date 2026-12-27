import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NumberService } from '../common/number.service';
import { CreatePatientDto, UpdatePatientDto } from './dto';
import { findLikelyDuplicate } from './dedup';

@Injectable()
export class PatientsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private numbers: NumberService,
  ) {}

  async create(tenantId: string, dto: CreatePatientDto, actorId: string) {
    const { force, ...data } = dto;
    // A mobile can carry several family members. Only soft-warn (not block) when
    // the same person looks already registered: same normalised name + gender +
    // age ±2. The client can retry with force=true to add anyway.
    if (!force) {
      const members = await this.prisma.patient.findMany({ where: { tenantId, mobile: dto.mobile } });
      const dup = findLikelyDuplicate(members, dto);
      if (dup) {
        throw new ConflictException(
          `A similar patient (${dup.name}, ${dup.age}/${dup.gender}) already exists on this number — use the existing record or confirm to add anyway`,
        );
      }
    }
    const labNumber = await this.numbers.labNumberFor(tenantId);
    const number = await this.numbers.assign('PATIENT', tenantId, labNumber);
    const patient = await this.prisma.patient.create({ data: { tenantId, number, ...data } });
    await this.audit.log({ userId: actorId, tenantId, action: 'PATIENT_CREATE', entity: 'Patient', entityId: patient.id });
    return patient;
  }

  // Lookup by mobile returns every family member on that number (tenant-scoped),
  // newest-registered first — the single-form flow lets staff pick the person.
  async findManyByMobile(tenantId: string, mobile: string) {
    return this.prisma.patient.findMany({
      where: { tenantId, mobile },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findAll(tenantId: string, search: string | undefined, page: number, limit: number) {
    const where: Prisma.PatientWhereInput = { tenantId };
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { mobile: { contains: search } },
        { number: { contains: search } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.patient.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.patient.count({ where }),
    ]);
    return { items, total };
  }

  async findOne(tenantId: string, id: string) {
    const patient = await this.prisma.patient.findFirst({
      where: { id, tenantId },
      include: {
        invoices: {
          orderBy: { createdAt: 'desc' },
          select: { id: true, number: true, visitNumber: true, reportNumber: true, total: true, paid: true, status: true, createdAt: true },
        },
      },
    });
    if (!patient) throw new NotFoundException('Patient not found');
    return patient;
  }

  async update(tenantId: string, id: string, dto: UpdatePatientDto, actorId: string) {
    await this.findOne(tenantId, id);
    const patient = await this.prisma.patient.update({ where: { id }, data: dto });
    await this.audit.log({ userId: actorId, tenantId, action: 'PATIENT_UPDATE', entity: 'Patient', entityId: id });
    return patient;
  }
}
