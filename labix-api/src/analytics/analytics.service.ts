import { Injectable } from '@nestjs/common';
import { InvoiceStatus, WorkflowStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private prisma: PrismaService) {}

  // ---- Tenant dashboard ----
  async tenantDashboard(tenantId: string) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const since = new Date();
    since.setDate(since.getDate() - 13); // last 14 days inclusive
    since.setHours(0, 0, 0, 0);

    const [patients, invoiceAgg, todayAgg, statusCounts, pipeline, recentInvoices] = await Promise.all([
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
      this.prisma.invoiceItem.groupBy({
        by: ['status'],
        where: { invoice: { tenantId }, cancelledAt: null },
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
      pipeline: this.fillPipeline(pipeline),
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
