import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { WorkflowStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CollectDto, EnterResultDto } from './dto';

// Collection → results → verification. Each lab item moves through:
// PENDING → COLLECTED → RECEIVED → IN_PROGRESS → RESULTED → VERIFIED
@Injectable()
export class WorkflowService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  private async getItem(tenantId: string, itemId: string) {
    const item = await this.prisma.invoiceItem.findFirst({
      where: { id: itemId, invoice: { tenantId } },
      include: { invoice: { select: { id: true, number: true } } },
    });
    if (!item) throw new NotFoundException('Test item not found');
    return item;
  }

  // Items awaiting collection/receiving (COLLECTOR worklist). Returns a flat,
  // mobile-friendly shape with everything the collect screen needs.
  async collectionQueue(tenantId: string) {
    const rows = await this.prisma.invoiceItem.findMany({
      where: { invoice: { tenantId }, status: { in: [WorkflowStatus.PENDING, WorkflowStatus.COLLECTED] } },
      include: {
        invoice: {
          select: {
            number: true,
            total: true,
            paid: true,
            scheduledAt: true,
            createdAt: true,
            patient: { select: { name: true, mobile: true, age: true, gender: true, address: true } },
          },
        },
        masterTest: { select: { sampleType: true } },
      },
      orderBy: [{ invoice: { scheduledAt: 'asc' } }, { invoice: { createdAt: 'asc' } }],
    });
    return rows.map((it) => ({
      id: it.id,
      testName: it.testName,
      sampleType: it.masterTest.sampleType,
      status: it.status,
      barcode: it.barcode,
      collectedAt: it.collectedAt,
      invoiceNumber: it.invoice.number,
      balance: it.invoice.total - it.invoice.paid,
      scheduledAt: it.invoice.scheduledAt ?? it.invoice.createdAt,
      patientName: it.invoice.patient.name,
      patientMobile: it.invoice.patient.mobile,
      patientAge: it.invoice.patient.age,
      patientGender: it.invoice.patient.gender,
      patientAddress: it.invoice.patient.address,
    }));
  }

  // Items ready for result entry (TECHNICIAN worklist).
  resultWorklist(tenantId: string) {
    return this.prisma.invoiceItem.findMany({
      where: { invoice: { tenantId }, status: { in: [WorkflowStatus.RECEIVED, WorkflowStatus.IN_PROGRESS] } },
      include: {
        invoice: { select: { number: true, patient: { select: { name: true, age: true, gender: true } } } },
        masterTest: { select: { unit: true, refRangeLow: true, refRangeHigh: true, refRangeText: true } },
      },
      orderBy: { invoice: { createdAt: 'asc' } },
    });
  }

  // Items awaiting verification (PATHOLOGIST worklist).
  verifyQueue(tenantId: string) {
    return this.prisma.invoiceItem.findMany({
      where: { invoice: { tenantId }, status: WorkflowStatus.RESULTED },
      include: {
        invoice: { select: { number: true, patient: { select: { name: true, age: true, gender: true } } } },
        enteredBy: { select: { name: true } },
      },
      orderBy: { enteredAt: 'asc' },
    });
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

  // Collect a sample with capture metadata. Idempotent: replaying an already-
  // collected item (e.g. from the offline queue) returns success without error,
  // and does not clobber the first capture. Conflict-safe for retries.
  async collect(tenantId: string, itemId: string, dto: CollectDto, actorId: string) {
    const item = await this.getItem(tenantId, itemId);

    if (item.status !== WorkflowStatus.PENDING) {
      // Already collected/received/etc — treat as a resolved duplicate sync.
      return { ...item, idempotent: true };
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
        collectedAt: dto.collectedAt ? new Date(dto.collectedAt) : new Date(),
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
    const allowed: WorkflowStatus[] = [WorkflowStatus.RECEIVED, WorkflowStatus.IN_PROGRESS, WorkflowStatus.RESULTED];
    if (!allowed.includes(item.status)) {
      throw new BadRequestException('Sample must be received before entering results');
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
    await this.audit.log({ userId: actorId, tenantId, action: 'RESULT_VERIFY', entity: 'InvoiceItem', entityId: itemId });
    return updated;
  }
}
