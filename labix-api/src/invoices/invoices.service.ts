import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InvoiceStatus, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AddPaymentDto, CreateInvoiceDto } from './dto';

@Injectable()
export class InvoicesService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  async create(tenantId: string, dto: CreateInvoiceDto, actorId: string) {
    const patient = await this.prisma.patient.findFirst({ where: { id: dto.patientId, tenantId } });
    if (!patient) throw new NotFoundException('Patient not found');

    // Resolve prices from the tenant's enabled catalog (snapshot into the item).
    const masterIds = dto.items.map((i) => i.masterTestId);
    const tenantTests = await this.prisma.tenantTest.findMany({
      where: { tenantId, masterTestId: { in: masterIds }, enabled: true, masterTest: { active: true } },
      include: { masterTest: { select: { name: true } } },
    });
    const byId = new Map(tenantTests.map((t) => [t.masterTestId, t]));

    const itemsData = dto.items.map((i) => {
      const tt = byId.get(i.masterTestId);
      if (!tt) throw new BadRequestException(`Test ${i.masterTestId} is not enabled for this lab`);
      return { masterTestId: i.masterTestId, testName: tt.masterTest.name, price: tt.price };
    });

    const subtotal = itemsData.reduce((s, i) => s + i.price, 0);
    const discount = dto.discount ?? 0;
    if (discount > subtotal) throw new BadRequestException('Discount cannot exceed subtotal');
    const total = subtotal - discount;

    const number = await this.nextNumber(tenantId);

    const invoice = await this.prisma.invoice.create({
      data: {
        tenantId,
        number,
        patientId: dto.patientId,
        createdById: actorId,
        subtotal,
        discount,
        total,
        status: InvoiceStatus.UNPAID,
        items: { create: itemsData },
      },
      include: this.detailInclude,
    });

    await this.audit.log({
      userId: actorId,
      tenantId,
      action: 'INVOICE_CREATE',
      entity: 'Invoice',
      entityId: invoice.id,
      meta: { number, total },
    });
    return invoice;
  }

  // Per-tenant sequential number. ponytail: count+1, fine at lab scale;
  // swap to a per-tenant counter row if two receptionists ever collide.
  private async nextNumber(tenantId: string): Promise<string> {
    const count = await this.prisma.invoice.count({ where: { tenantId } });
    return `INV-${String(count + 1).padStart(5, '0')}`;
  }

  private detailInclude = {
    patient: { select: { id: true, name: true, mobile: true, gender: true, age: true } },
    items: true,
    payments: { orderBy: { createdAt: 'asc' as const }, include: { receivedBy: { select: { name: true } } } },
    createdBy: { select: { name: true } },
  };

  async findAll(
    tenantId: string,
    status: string | undefined,
    search: string | undefined,
    page: number,
    limit: number,
  ) {
    const where: Prisma.InvoiceWhereInput = { tenantId };
    if (status) where.status = status as InvoiceStatus;
    if (search) {
      where.OR = [
        { number: { contains: search } },
        { patient: { name: { contains: search } } },
        { patient: { mobile: { contains: search } } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { patient: { select: { name: true, mobile: true } }, _count: { select: { items: true } } },
      }),
      this.prisma.invoice.count({ where }),
    ]);
    return { items, total };
  }

  async findOne(tenantId: string, id: string) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id, tenantId }, include: this.detailInclude });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return { ...invoice, balance: invoice.total - invoice.paid };
  }

  async addPayment(tenantId: string, id: string, dto: AddPaymentDto, actorId: string) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id, tenantId } });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status === InvoiceStatus.CANCELLED) throw new BadRequestException('Invoice is cancelled');

    const balance = invoice.total - invoice.paid;
    if (dto.amount > balance) throw new BadRequestException(`Amount exceeds balance of ${balance} paise`);

    const newPaid = invoice.paid + dto.amount;
    const fullyPaid = newPaid >= invoice.total;
    const status = fullyPaid ? InvoiceStatus.PAID : InvoiceStatus.PARTIAL;

    // Report link token is minted only on full payment (report stays locked until then).
    const reportToken = fullyPaid && !invoice.reportToken ? randomUUID().replace(/-/g, '') : invoice.reportToken;

    await this.prisma.$transaction([
      this.prisma.payment.create({
        data: { invoiceId: id, amount: dto.amount, mode: dto.mode, reference: dto.reference, receivedById: actorId },
      }),
      this.prisma.invoice.update({ where: { id }, data: { paid: newPaid, status, reportToken } }),
    ]);

    await this.audit.log({
      userId: actorId,
      tenantId,
      action: 'PAYMENT_ADD',
      entity: 'Invoice',
      entityId: id,
      meta: { amount: dto.amount, mode: dto.mode, status },
    });
    return this.findOne(tenantId, id);
  }

  async cancel(tenantId: string, id: string, actorId: string) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id, tenantId } });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.paid > 0) throw new BadRequestException('Cannot cancel an invoice with payments');
    await this.prisma.invoice.update({ where: { id }, data: { status: InvoiceStatus.CANCELLED } });
    await this.audit.log({ userId: actorId, tenantId, action: 'INVOICE_CANCEL', entity: 'Invoice', entityId: id });
    return this.findOne(tenantId, id);
  }
}
