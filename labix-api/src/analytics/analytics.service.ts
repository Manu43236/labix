import { Injectable } from '@nestjs/common';
import { InvoiceStatus, Role, WorkflowStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

// Finance figures (revenue, outstanding, billing) are only ever returned to
// these roles — the API, not the UI, is the gate.
const FINANCE_ROLES: Role[] = [Role.ADMIN, Role.MANAGER];

type Card = { key: string; label: string; value: number; money?: boolean };

@Injectable()
export class AnalyticsService {
  constructor(private prisma: PrismaService) {}

  private startOfToday(): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  // Role-specific operational cards. These carry no revenue totals, so they are
  // safe for every role; finance roles additionally get the full finance block.
  private async roleCards(tenantId: string, role: Role): Promise<Card[]> {
    const today = this.startOfToday();
    const notCancelledItem = { invoice: { tenantId }, cancelledAt: null };

    switch (role) {
      case Role.RECEPTIONIST: {
        const [todayPatients, pendingPayments, reportsReady] = await Promise.all([
          this.prisma.patient.count({ where: { tenantId, createdAt: { gte: today } } }),
          this.prisma.invoice.count({ where: { tenantId, status: { in: [InvoiceStatus.UNPAID, InvoiceStatus.PARTIAL] } } }),
          this.prisma.invoice.count({ where: { tenantId, status: { not: InvoiceStatus.CANCELLED }, items: { some: { status: WorkflowStatus.VERIFIED, cancelledAt: null } } } }),
        ]);
        return [
          { key: 'todayPatients', label: "Today's Patients", value: todayPatients },
          { key: 'pendingPayments', label: 'Pending Payments', value: pendingPayments },
          { key: 'reportsReady', label: 'Reports Ready', value: reportsReady },
        ];
      }
      case Role.COLLECTOR: {
        const [pendingCollections, collectedToday] = await Promise.all([
          this.prisma.invoiceItem.count({ where: { ...notCancelledItem, status: WorkflowStatus.PENDING } }),
          this.prisma.sample.count({ where: { invoiceItem: notCancelledItem, collected: true, collectedAt: { gte: today } } }),
        ]);
        return [
          { key: 'pendingCollections', label: 'Pending Collections', value: pendingCollections },
          { key: 'collectedToday', label: 'Collected Today', value: collectedToday },
        ];
      }
      case Role.TECHNICIAN: {
        const [waiting, enteredToday, rejected] = await Promise.all([
          this.prisma.invoiceItem.count({ where: { ...notCancelledItem, status: { in: [WorkflowStatus.COLLECTED, WorkflowStatus.RECEIVED, WorkflowStatus.IN_PROGRESS] } } }),
          this.prisma.invoiceItem.count({ where: { ...notCancelledItem, enteredAt: { gte: today } } }),
          this.prisma.sample.count({ where: { invoiceItem: notCancelledItem, rejectedAt: { not: null }, collected: false } }),
        ]);
        return [
          { key: 'waiting', label: 'Waiting for Results', value: waiting },
          { key: 'enteredToday', label: 'Entered Today', value: enteredToday },
          { key: 'rejected', label: 'Rejected Samples', value: rejected },
        ];
      }
      case Role.PATHOLOGIST: {
        const [waitingVerification, verifiedToday, critical] = await Promise.all([
          this.prisma.invoiceItem.count({ where: { ...notCancelledItem, status: WorkflowStatus.RESULTED } }),
          this.prisma.invoiceItem.count({ where: { ...notCancelledItem, verifiedAt: { gte: today } } }),
          this.prisma.invoiceItem.count({ where: { ...notCancelledItem, status: WorkflowStatus.RESULTED, paramResults: { some: { flag: { in: ['HH', 'LL'] } } } } }),
        ]);
        return [
          { key: 'waitingVerification', label: 'Waiting Verification', value: waitingVerification },
          { key: 'verifiedToday', label: 'Verified Today', value: verifiedToday },
          { key: 'critical', label: 'Critical Results', value: critical },
        ];
      }
      default:
        return [];
    }
  }

  // ---- Tenant dashboard ----
  // Finance block is computed and returned ONLY for ADMIN/MANAGER; every other
  // role gets its operational cards + the (non-financial) sample pipeline.
  async tenantDashboard(tenantId: string, role: Role) {
    const finance = FINANCE_ROLES.includes(role);
    const pipelineRows = await this.prisma.invoiceItem.groupBy({
      by: ['status'],
      where: { invoice: { tenantId }, cancelledAt: null },
      _count: true,
    });
    const pipeline = this.fillPipeline(pipelineRows);
    const cards = await this.roleCards(tenantId, role);

    if (!finance) {
      return { role, finance: false, cards, pipeline };
    }
    const full = await this.financeDashboard(tenantId);
    return { role, finance: true, cards, pipeline, ...full };
  }

  private async financeDashboard(tenantId: string) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const since = new Date();
    since.setDate(since.getDate() - 13); // last 14 days inclusive
    since.setHours(0, 0, 0, 0);

    const [patients, invoiceAgg, todayAgg, statusCounts, recentInvoices] = await Promise.all([
      this.prisma.patient.count({ where: { tenantId } }),
      this.prisma.invoice.aggregate({
        where: { tenantId, status: { not: InvoiceStatus.CANCELLED } },
        _sum: { total: true, paid: true },
        _count: true,
      }),
      this.prisma.invoice.aggregate({
        where: { tenantId, status: { not: InvoiceStatus.CANCELLED }, createdAt: { gte: startOfToday } },
        _sum: { paid: true },
        _count: true,
      }),
      this.prisma.invoice.groupBy({
        by: ['status'],
        where: { tenantId },
        _count: true,
      }),
      this.prisma.invoice.findMany({
        where: { tenantId, status: { not: InvoiceStatus.CANCELLED }, createdAt: { gte: since } },
        select: { createdAt: true, paid: true, total: true },
      }),
    ]);

    const billed = invoiceAgg._sum.total ?? 0;
    const collected = invoiceAgg._sum.paid ?? 0;

    // Revenue trend bucketed by day (paise collected per day).
    const trendMap = new Map<string, number>();
    for (let i = 0; i < 14; i++) {
      const d = new Date(since);
      d.setDate(since.getDate() + i);
      trendMap.set(d.toISOString().slice(0, 10), 0);
    }
    for (const inv of recentInvoices) {
      const key = inv.createdAt.toISOString().slice(0, 10);
      if (trendMap.has(key)) trendMap.set(key, (trendMap.get(key) ?? 0) + inv.paid);
    }
    const revenueTrend = [...trendMap.entries()].map(([date, amount]) => ({ date, amount }));

    return {
      kpis: {
        patients,
        invoices: invoiceAgg._count,
        billed,
        collected,
        outstanding: billed - collected,
        todayCollected: todayAgg._sum.paid ?? 0,
        todayInvoices: todayAgg._count,
      },
      invoiceStatus: this.fillStatus(statusCounts),
      revenueTrend,
    };
  }

  private fillStatus(rows: { status: InvoiceStatus; _count: number }[]) {
    const base: Record<string, number> = { UNPAID: 0, PARTIAL: 0, PAID: 0, CANCELLED: 0 };
    for (const r of rows) base[r.status] = r._count;
    return base;
  }

  private fillPipeline(rows: { status: WorkflowStatus; _count: number }[]) {
    const base: Record<string, number> = {
      PENDING: 0,
      COLLECTED: 0,
      RECEIVED: 0,
      IN_PROGRESS: 0,
      RESULTED: 0,
      VERIFIED: 0,
    };
    for (const r of rows) base[r.status] = r._count;
    return base;
  }

  // ---- Super Admin platform overview ----
  async platformOverview() {
    const [tenants, activeTenants, patients, invoiceAgg, perTenant] = await Promise.all([
      this.prisma.tenant.count(),
      this.prisma.tenant.count({ where: { active: true } }),
      this.prisma.patient.count(),
      this.prisma.invoice.aggregate({
        where: { status: { not: InvoiceStatus.CANCELLED } },
        _sum: { total: true, paid: true },
        _count: true,
      }),
      this.prisma.tenant.findMany({
        select: {
          id: true,
          name: true,
          code: true,
          active: true,
          _count: { select: { patients: true, invoices: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      kpis: {
        tenants,
        activeTenants,
        patients,
        invoices: invoiceAgg._count,
        billed: invoiceAgg._sum.total ?? 0,
        collected: invoiceAgg._sum.paid ?? 0,
      },
      tenants: perTenant,
    };
  }
}
