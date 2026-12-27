import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InvoiceStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  // Builds the full report straight from the DB — nothing is stored as a file.
  private async build(where: { id?: string; reportToken?: string }, tenantId?: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { ...where, ...(tenantId ? { tenantId } : {}) },
      include: {
        tenant: { select: { name: true, code: true, phone: true, email: true, address: true, city: true } },
        patient: { select: { name: true, mobile: true, gender: true, age: true } },
        items: {
          where: { cancelledAt: null }, // cancelled tests never appear on a report
          include: {
            masterTest: { select: { category: { select: { name: true } }, method: true } },
            enteredBy: { select: { name: true } },
            verifiedBy: { select: { name: true } },
            samples: { where: { collected: true }, orderBy: { createdAt: 'asc' } },
          },
        },
      },
    });
    if (!invoice) throw new NotFoundException('Report not found');
    if (invoice.status === InvoiceStatus.CANCELLED)
      throw new NotFoundException('Report unavailable — this invoice is cancelled');

    const paid = invoice.status === InvoiceStatus.PAID;
    const items = invoice.items.map((it) => ({
      id: it.id,
      testName: it.testName,
      category: it.masterTest.category.name,
      method: it.masterTest.method,
      status: it.status,
      resultValue: it.resultValue,
      resultUnit: it.resultUnit,
      refRange: it.refRange,
      resultFlag: it.resultFlag,
      resultNote: it.resultNote,
      enteredBy: it.enteredBy?.name ?? null,
      verifiedBy: it.verifiedBy?.name ?? null,
      verifiedAt: it.verifiedAt,
      specimens: it.samples.map((s) => ({ sampleType: s.sampleType, number: s.number, serial: s.serial })),
    }));

    return {
      invoice: {
        id: invoice.id,
        // Report id (REP-…) is the report's own number, separate from the invoice
        // number. Falls back to visit number only if not yet verified.
        reportNumber: invoice.reportNumber,
        number: invoice.number,
        visitNumber: invoice.visitNumber,
        date: invoice.createdAt,
        status: invoice.status,
        total: invoice.total,
        paid: invoice.paid,
        balance: invoice.total - invoice.paid,
      },
      lab: invoice.tenant,
      patient: invoice.patient,
      items,
      // The shareable/printable report is unlocked only after full payment.
      locked: !paid,
    };
  }

  // Authenticated staff view: previewable even while unpaid (locked flag signals UI).
  forInvoice(tenantId: string, invoiceId: string) {
    return this.build({ id: invoiceId }, tenantId);
  }

  // Public shareable link: hard-blocked until the invoice is fully paid.
  async forToken(token: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { reportToken: token },
      select: { status: true },
    });
    if (!invoice) throw new NotFoundException('Report not found');
    if (invoice.status !== InvoiceStatus.PAID) {
      throw new ForbiddenException('Report is locked until the invoice is fully paid');
    }
    return this.build({ reportToken: token });
  }
}
