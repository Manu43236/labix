import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { WorkflowStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EnterResultDto } from './dto';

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

  // Items awaiting collection/receiving (COLLECTOR worklist).
  collectionQueue(tenantId: string) {
    return this.prisma.invoiceItem.findMany({
      where: { invoice: { tenantId }, status: { in: [WorkflowStatus.PENDING, WorkflowStatus.COLLECTED] } },
      include: {
        invoice: { select: { number: true, patient: { select: { name: true, mobile: true } } } },
        masterTest: { select: { sampleType: true } },
      },
      orderBy: { invoice: { createdAt: 'asc' } },
    });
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

  collect(tenantId: string, itemId: string, actorId: string) {
    return this.transition(tenantId, itemId, WorkflowStatus.COLLECTED, actorId, [WorkflowStatus.PENDING]);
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
