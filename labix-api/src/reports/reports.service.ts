import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InvoiceStatus } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

// Hardened report links expire after this window; resend rotates the token.
const REPORT_LINK_TTL_DAYS = 30;
const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

// Normalise an Indian patient mobile to a wa.me target: country code + 10 digits,
// digits only. Handles already-prefixed (91…), spaced/dashed, and +91 forms.
export function toWaNumber(mobile: string | null | undefined): string {
  const digits = (mobile ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  return `91${digits.slice(-10)}`;
}

@Injectable()
export class ReportsService {
  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
    private audit: AuditService,
  ) {}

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
            paramResults: { orderBy: { sortOrder: 'asc' } },
            samples: { where: { collected: true }, orderBy: { createdAt: 'asc' }, include: { container: true } },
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
      // Per-parameter rows for multi-parameter tests (empty for single-value).
      parameters: it.paramResults.map((r) => ({
        id: r.id,
        name: r.name,
        value: r.value,
        unit: r.unit,
        refRange: r.refRange,
        flag: r.flag,
      })),
      specimens: it.samples.map((s) => ({
        sampleType: s.sampleType,
        number: s.number,
        serial: s.serial,
        container: s.container?.name ?? null,
        capColour: s.container?.capColour ?? null,
      })),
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

  // Prepare a shareable report link for a manual WhatsApp send. There is no
  // Business API — the staff member taps WhatsApp themselves; we only build the
  // wa.me chat link and record the send intent. The token is minted on demand
  // so a link can go out before payment, but the link itself stays locked until
  // the invoice is fully paid (enforced in forToken, re-checked at open time).
  async sendLink(tenantId: string, invoiceId: string, actorId: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, tenantId },
      select: {
        id: true,
        reportToken: true,
        reportNumber: true,
        status: true,
        patient: { select: { name: true, mobile: true } },
      },
    });
    if (!invoice) throw new NotFoundException('Report not found');
    if (invoice.status === InvoiceStatus.CANCELLED)
      throw new BadRequestException('Report unavailable — this invoice is cancelled');

    // Mint a fresh high-entropy raw token; store only its hash + a new expiry and
    // clear any prior revocation. Rotating on every send means a resend silently
    // revokes the previous link. The raw value is returned once, in the URL only.
    const token = randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');
    await this.prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        reportTokenHash: sha256(token),
        reportTokenExpiresAt: new Date(Date.now() + REPORT_LINK_TTL_DAYS * 24 * 60 * 60 * 1000),
        reportTokenRevokedAt: null,
      },
    });

    // The web app serves the public report at /r/:token on its own origin.
    const base = (this.config.get<string>('CORS_ORIGIN')?.split(',')[0] ?? '').trim() || 'https://app.thelabix.com';
    const link = `${base.replace(/\/+$/, '')}/r/${token}`;

    const waNumber = toWaNumber(invoice.patient.mobile);
    const first = invoice.patient.name.split(' ')[0] || invoice.patient.name;
    const ref = invoice.reportNumber ? ` (${invoice.reportNumber})` : '';
    const message =
      `Dear ${first}, your lab report${ref} is ready. ` +
      `View it securely here: ${link}\n\n` +
      `The report opens once your payment is complete. Please do not share this link.`;
    const waUrl = `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;

    await this.audit.log({
      tenantId,
      userId: actorId,
      action: 'REPORT_SEND_CLICKED',
      entity: 'Invoice',
      entityId: invoice.id,
      meta: { to: waNumber, reportNumber: invoice.reportNumber, locked: invoice.status !== InvoiceStatus.PAID },
    });

    return { link, waUrl, mobile: waNumber, message };
  }

  // Public shareable link. Resolves a hardened (hashed) token first, falling back
  // to a legacy plaintext token so already-issued links keep working. Hardened
  // tokens can expire or be revoked. At OPEN time we re-check BOTH gates: the
  // invoice must be fully paid AND have a verified report (reportNumber minted).
  async forToken(token: string) {
    const hash = sha256(token);
    const invoice = await this.prisma.invoice.findFirst({
      where: { OR: [{ reportTokenHash: hash }, { reportToken: token }] },
      select: {
        id: true,
        status: true,
        reportNumber: true,
        reportTokenHash: true,
        reportTokenExpiresAt: true,
        reportTokenRevokedAt: true,
      },
    });
    if (!invoice) throw new NotFoundException('Report not found');

    // Expiry / revocation apply only to hardened tokens (matched by hash).
    // Legacy plaintext links have no hash and keep resolving.
    if (invoice.reportTokenHash === hash) {
      if (invoice.reportTokenRevokedAt) throw new ForbiddenException('This report link has been revoked');
      if (invoice.reportTokenExpiresAt && invoice.reportTokenExpiresAt.getTime() < Date.now())
        throw new ForbiddenException('This report link has expired');
    }

    if (invoice.status !== InvoiceStatus.PAID)
      throw new ForbiddenException('Report is locked until the invoice is fully paid');
    if (!invoice.reportNumber)
      throw new ForbiddenException('Report is not ready — no verified results yet');

    return this.build({ id: invoice.id });
  }

  // Immediately kill a shared link. The next open fails even if it hasn't expired.
  async revoke(tenantId: string, invoiceId: string, actorId: string) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id: invoiceId, tenantId }, select: { id: true } });
    if (!invoice) throw new NotFoundException('Report not found');
    await this.prisma.invoice.update({ where: { id: invoice.id }, data: { reportTokenRevokedAt: new Date() } });
    await this.audit.log({ tenantId, userId: actorId, action: 'REPORT_LINK_REVOKED', entity: 'Invoice', entityId: invoice.id });
    return { revoked: true };
  }
}
