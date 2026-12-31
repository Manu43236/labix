import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InvoiceStatus, PaymentMode, Prisma, WorkflowStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NumberService } from '../common/number.service';
import { AddPaymentDto, CancelDto, CreateInvoiceDto } from './dto';
import { activeTotals, refundFor, statusFor } from './cancel-math';

@Injectable()
export class InvoicesService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private numbers: NumberService,
  ) {}

  async create(tenantId: string, dto: CreateInvoiceDto, actorId: string, idempotencyKey?: string) {
    const patient = await this.prisma.patient.findFirst({ where: { id: dto.patientId, tenantId } });
    if (!patient) throw new NotFoundException('Patient not found');

    // Resolve prices from the tenant's enabled catalog (snapshot into the item).
    const masterIds = dto.items.map((i) => i.masterTestId);
    const tenantTests = await this.prisma.tenantTest.findMany({
      where: { tenantId, masterTestId: { in: masterIds }, enabled: true, masterTest: { active: true } },
      include: { masterTest: { select: { name: true } } },
    });
    const byId = new Map(tenantTests.map((t) => [t.masterTestId, t]));

    const itemsBase = dto.items.map((i) => {
      const tt = byId.get(i.masterTestId);
      if (!tt) throw new BadRequestException(`Test ${i.masterTestId} is not enabled for this lab`);
      return { masterTestId: i.masterTestId, testName: tt.masterTest.name, price: tt.price };
    });

    const subtotal = itemsBase.reduce((s, i) => s + i.price, 0);
    const discount = dto.discount ?? 0;
    if (discount > subtotal) throw new BadRequestException('Discount cannot exceed subtotal');
    const total = subtotal - discount;

    // A new order is a Visit: assign its visit number now; the invoice number is
    // minted later, on the first payment (see addPayment). Each ordered test gets
    // its own test id (TS-…) at order time.
    const labNumber = await this.numbers.labNumberFor(tenantId);
    const visitNumber = await this.numbers.assign('VISIT', tenantId, labNumber);
    const itemsData: Array<{ masterTestId: string; testName: string; price: number; number: string }> = [];
    for (const it of itemsBase) {
      itemsData.push({ ...it, number: await this.numbers.assign('TEST', tenantId, labNumber) });
    }

    const invoice = await this.prisma.invoice.create({
      data: {
        tenantId,
        visitNumber,
        patientId: dto.patientId,
        createdById: actorId,
        subtotal,
        discount,
        total,
        status: InvoiceStatus.UNPAID,
        ...(idempotencyKey ? { idempotencyKey } : {}),
        items: { create: itemsData },
      },
      include: this.detailInclude,
    });

    await this.audit.log({
      userId: actorId,
      tenantId,
      action: 'VISIT_CREATE',
      entity: 'Invoice',
      entityId: invoice.id,
      meta: { visitNumber, total },
    });
    return invoice;
  }

  private detailInclude = {
    patient: { select: { id: true, name: true, mobile: true, gender: true, age: true } },
    items: { include: { cancelledBy: { select: { name: true } } } },
    payments: { orderBy: { createdAt: 'asc' as const }, include: { receivedBy: { select: { name: true } } } },
    createdBy: { select: { name: true } },
    cancelledBy: { select: { name: true } },
  };

  // Turn a comma-separated status filter into OR'd Prisma conditions. Accepts
  // the InvoiceStatus enum values plus the derived "NO_INVOICE" token (a visit
  // that never took a payment, so it has no invoice number yet — and isn't
  // cancelled, which the UI shows as its own state). Single legacy values like
  // `status=UNPAID` still work. Unknown tokens are ignored.
  private statusConditions(status: string | undefined): Prisma.InvoiceWhereInput[] {
    if (!status) return [];
    const tokens = status.split(',').map((t) => t.trim().toUpperCase()).filter(Boolean);
    const conditions: Prisma.InvoiceWhereInput[] = [];
    const enums = tokens.filter((t): t is InvoiceStatus => t in InvoiceStatus);
    if (enums.length) conditions.push({ status: { in: enums } });
    if (tokens.includes('NO_INVOICE'))
      conditions.push({ number: null, status: { not: InvoiceStatus.CANCELLED } });
    return conditions;
  }

  // Free-text search across every human-facing identifier (current + legacy) and
  // the patient. Shared by the list endpoints so search behaves the same.
  private searchConditions(search: string): Prisma.InvoiceWhereInput[] {
    return [
      { number: { contains: search } },
      { visitNumber: { contains: search } },
      { reportNumber: { contains: search } },
      { legacyNumber: { contains: search } },
      { legacyVisitNumber: { contains: search } },
      { patient: { name: { contains: search } } },
      { patient: { mobile: { contains: search } } },
      { patient: { number: { contains: search } } },
      { items: { some: { number: { contains: search } } } }, // test id (TS-…)
      { items: { some: { samples: { some: { number: { contains: search } } } } } }, // collection id (COL-…)
      { items: { some: { samples: { some: { serial: { contains: search } } } } } }, // legacy accession serial
    ];
  }

  // `invoiced` filters to rows that actually have an invoice number (payment
  // made, including cancelled-after-payment). The Invoices screen passes it; the
  // Visits screen omits it to see every order. `reported` filters to rows that
  // have a releasable report — at least one verified (non-cancelled) test — even
  // when there is no invoice/payment yet (the Reports screen passes it).
  async findAll(
    tenantId: string,
    status: string | undefined,
    search: string | undefined,
    page: number,
    limit: number,
    invoiced?: boolean,
    reported?: boolean,
  ) {
    const where: Prisma.InvoiceWhereInput = { tenantId };
    const and: Prisma.InvoiceWhereInput[] = [];
    const statusOr = this.statusConditions(status);
    if (statusOr.length) and.push({ OR: statusOr });
    if (invoiced) where.number = { not: null };
    if (reported) {
      // A report exists once a test is verified; a cancelled visit has no report.
      and.push({ status: { not: InvoiceStatus.CANCELLED } });
      and.push({ items: { some: { status: WorkflowStatus.VERIFIED, cancelledAt: null } } });
    }
    if (search) {
      and.push({ OR: this.searchConditions(search) });
    }
    if (and.length) where.AND = and;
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

    // The invoice number is minted on the FIRST payment — this is the moment a
    // Visit becomes an Invoice.
    const number = invoice.number ?? (await this.numbers.assign('INVOICE', tenantId, await this.numbers.labNumberFor(tenantId)));

    // Report link token is minted only on full payment (report stays locked until then).
    const reportToken = fullyPaid && !invoice.reportToken ? randomUUID().replace(/-/g, '') : invoice.reportToken;

    await this.prisma.$transaction([
      this.prisma.payment.create({
        data: { invoiceId: id, amount: dto.amount, mode: dto.mode, reference: dto.reference, receivedById: actorId },
      }),
      this.prisma.invoice.update({ where: { id }, data: { paid: newPaid, status, reportToken, number } }),
    ]);

    await this.audit.log({
      userId: actorId,
      tenantId,
      action: 'PAYMENT_ADD',
      entity: 'Invoice',
      entityId: id,
      meta: { amount: dto.amount, mode: dto.mode, status, number },
    });
    return this.findOne(tenantId, id);
  }

  // ---- Cancellation ----
  //
  // Stage rules (enforced here AND surfaced in the UI):
  //  • A VERIFIED test (report released) can never be cancelled.
  //  • PENDING (no sample yet) cancels cleanly.
  //  • Anything between — sample collected / received / in progress / resulted —
  //    is allowed but flagged (flaggedSampleCollected in the audit meta), since a
  //    physical sample already exists and may need disposal.
  // Money: a cancelled test's amount is excluded from the invoice total; if the
  // patient had paid for it, the overpayment is refunded (a negative Payment row
  // so it stays in payment history and nets out of revenue).

  private readonly refundMode = PaymentMode.CASH;

  // Cancel a single test on an invoice.
  async cancelItem(tenantId: string, itemId: string, dto: CancelDto, actorId: string) {
    const item = await this.prisma.invoiceItem.findFirst({
      where: { id: itemId, invoice: { tenantId } },
      include: { invoice: { include: { items: true } } },
    });
    if (!item) throw new NotFoundException('Test item not found');
    const invoice = item.invoice;
    if (invoice.status === InvoiceStatus.CANCELLED) throw new BadRequestException('Invoice is already cancelled');
    if (item.cancelledAt) throw new BadRequestException('Test is already cancelled');
    if (item.status === WorkflowStatus.VERIFIED)
      throw new BadRequestException('A verified test cannot be cancelled — its report is already released');

    const flaggedSampleCollected = item.status !== WorkflowStatus.PENDING;

    // Project the invoice with this item removed, then refund any overpayment.
    const projected = invoice.items.map((i) => (i.id === itemId ? { ...i, cancelledAt: new Date() } : i));
    const { subtotal, discount, total } = activeTotals(projected, invoice.discount);
    const anyActive = projected.some((i) => !i.cancelledAt);
    const refund = refundFor(invoice.paid, total);
    const newPaid = invoice.paid - refund;
    const status = statusFor(total, newPaid, anyActive);

    const now = new Date();
    const tx: Prisma.PrismaPromise<unknown>[] = [
      this.prisma.invoiceItem.update({
        where: { id: itemId },
        data: {
          cancelledAt: now,
          cancelledById: actorId,
          cancelReason: dto.reason,
          cancelRemarks: dto.remarks,
          refundAmount: refund,
        },
      }),
      this.prisma.invoice.update({
        where: { id: invoice.id },
        data: {
          subtotal,
          discount,
          total,
          paid: newPaid,
          status,
          ...(anyActive
            ? {}
            : {
                cancelledAt: now,
                cancelledById: actorId,
                cancelReason: dto.reason,
                cancelRemarks: dto.remarks,
              }),
        },
      }),
    ];
    if (refund > 0) tx.push(this.refundPayment(invoice.id, refund, dto.reason, item.testName, actorId));
    await this.prisma.$transaction(tx);

    await this.audit.log({
      userId: actorId,
      tenantId,
      action: 'INVOICE_ITEM_CANCEL',
      entity: 'InvoiceItem',
      entityId: itemId,
      meta: {
        visitNumber: invoice.visitNumber,
        invoiceNumber: invoice.number,
        testName: item.testName,
        reason: dto.reason,
        remarks: dto.remarks ?? null,
        refund,
        flaggedSampleCollected,
        priorStatus: item.status,
        invoiceCancelled: !anyActive,
      },
    });
    return this.findOne(tenantId, invoice.id);
  }

  // Cancel the whole invoice (void every remaining test, refund everything paid).
  async cancel(tenantId: string, id: string, dto: CancelDto, actorId: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, tenantId },
      include: { items: true },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status === InvoiceStatus.CANCELLED) throw new BadRequestException('Invoice is already cancelled');

    const active = invoice.items.filter((i) => !i.cancelledAt);
    if (active.some((i) => i.status === WorkflowStatus.VERIFIED))
      throw new BadRequestException('Invoice has a verified test — its report is released and it cannot be cancelled');

    const flaggedSampleCollected = active.some((i) => i.status !== WorkflowStatus.PENDING);
    const refund = invoice.paid; // full paid amount is refunded
    const now = new Date();

    const tx: Prisma.PrismaPromise<unknown>[] = [
      this.prisma.invoiceItem.updateMany({
        where: { invoiceId: id, cancelledAt: null },
        data: { cancelledAt: now, cancelledById: actorId, cancelReason: dto.reason, cancelRemarks: dto.remarks },
      }),
      this.prisma.invoice.update({
        where: { id },
        data: {
          status: InvoiceStatus.CANCELLED,
          paid: invoice.paid - refund,
          cancelledAt: now,
          cancelledById: actorId,
          cancelReason: dto.reason,
          cancelRemarks: dto.remarks,
        },
      }),
    ];
    if (refund > 0) tx.push(this.refundPayment(id, refund, dto.reason, `Visit ${invoice.visitNumber ?? invoice.number}`, actorId));
    await this.prisma.$transaction(tx);

    await this.audit.log({
      userId: actorId,
      tenantId,
      action: 'INVOICE_CANCEL',
      entity: 'Invoice',
      entityId: id,
      meta: {
        visitNumber: invoice.visitNumber,
        invoiceNumber: invoice.number,
        reason: dto.reason,
        remarks: dto.remarks ?? null,
        refund,
        testsCancelled: active.length,
        flaggedSampleCollected,
      },
    });
    return this.findOne(tenantId, id);
  }

  // A refund is a negative payment: it stays in the visible payment history and
  // nets out of `paid`, so revenue/analytics exclude the refunded amount.
  private refundPayment(invoiceId: string, amount: number, reason: string, label: string, actorId: string) {
    return this.prisma.payment.create({
      data: {
        invoiceId,
        amount: -amount,
        mode: this.refundMode,
        reference: `Refund — ${label} (${reason})`,
        receivedById: actorId,
      },
    });
  }
}
