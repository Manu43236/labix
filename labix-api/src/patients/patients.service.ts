import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreatePatientDto, UpdatePatientDto } from './dto';

@Injectable()
export class PatientsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  async create(tenantId: string, dto: CreatePatientDto, actorId: string) {
    const dup = await this.prisma.patient.findFirst({ where: { tenantId, mobile: dto.mobile } });
    if (dup) throw new ConflictException('A patient with this mobile already exists');
    const patient = await this.prisma.patient.create({ data: { tenantId, ...dto } });
    await this.audit.log({ userId: actorId, tenantId, action: 'PATIENT_CREATE', entity: 'Patient', entityId: patient.id });
    return patient;
  }

  // Fast lookup used by the single-form flow: type a mobile, pull the patient.
  async findByMobile(tenantId: string, mobile: string) {
    return this.prisma.patient.findFirst({ where: { tenantId, mobile } });
  }

  async findAll(tenantId: string, search: string | undefined, page: number, limit: number) {
    const where: Prisma.PatientWhereInput = { tenantId };
    if (search) {
      where.OR = [{ name: { contains: search } }, { mobile: { contains: search } }];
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
          select: { id: true, number: true, visitNumber: true, total: true, paid: true, status: true, createdAt: true },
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
