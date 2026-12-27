/**
 * One-time backfill for the numbering standard.
 *
 * Run AFTER `prisma migrate deploy` (or `migrate dev`) and `prisma generate`:
 *     npx ts-node prisma/backfill-numbers.ts
 *
 * - Assigns every lab a permanent running number (01, 02, … in creation order).
 * - Numbers existing patients (PT), visits (VT), invoices (INV) and reports (REP)
 *   per-lab in creation order, zero-padded to ≥5 digits (grows naturally).
 * - Old visit/invoice numbers are preserved in legacyVisitNumber / legacyNumber
 *   so existing links and search still resolve.
 * - Seeds the Counter rows so live assignment continues after the backfilled max.
 * - Idempotent: re-running skips rows already migrated.
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const GLOBAL_SCOPE = '__global__';
const pad = (n: number, min: number) => String(n).padStart(min, '0');
const labLabel = (lab: number) => pad(lab, 2);
const fmt = (prefix: string, lab: number, seq: number) => `${prefix}-${labLabel(lab)}-${pad(seq, 5)}`;

async function setCounter(scope: string, entity: string, value: number) {
  await prisma.counter.upsert({
    where: { scope_entity: { scope, entity } },
    create: { scope, entity, value },
    update: { value },
  });
}

async function main() {
  // 1) Lab numbers, in creation order.
  const tenants = await prisma.tenant.findMany({ orderBy: { createdAt: 'asc' } });
  let labSeq = 0;
  for (const t of tenants) {
    let labNumber = t.labNumber ?? null;
    if (labNumber == null) {
      labNumber = ++labSeq;
      await prisma.tenant.update({ where: { id: t.id }, data: { labNumber } });
    } else {
      labSeq = Math.max(labSeq, labNumber);
    }
    await backfillTenant(t.id, labNumber);
  }
  await setCounter(GLOBAL_SCOPE, 'LAB', labSeq);
  console.log(`✔ Backfill complete for ${tenants.length} lab(s).`);
}

async function backfillTenant(tenantId: string, lab: number) {
  // Patients
  const patients = await prisma.patient.findMany({ where: { tenantId }, orderBy: { createdAt: 'asc' } });
  let pSeq = 0;
  for (const p of patients) {
    if (p.number) { pSeq = Math.max(pSeq, seqOf(p.number)); continue; }
    pSeq += 1;
    await prisma.patient.update({ where: { id: p.id }, data: { number: fmt('PT', lab, pSeq) } });
  }
  await setCounter(tenantId, 'PATIENT', pSeq);

  // Visits (every invoice row has a visit number)
  const invoices = await prisma.invoice.findMany({
    where: { tenantId },
    orderBy: { createdAt: 'asc' },
    include: { items: { select: { status: true, cancelledAt: true } } },
  });
  let vSeq = 0;
  let iSeq = 0;
  let rSeq = 0;
  for (const inv of invoices) {
    // Visit number
    if (inv.legacyVisitNumber) {
      vSeq = Math.max(vSeq, seqOf(inv.visitNumber));
    } else {
      vSeq += 1;
      await prisma.invoice.update({
        where: { id: inv.id },
        data: { legacyVisitNumber: inv.visitNumber, visitNumber: fmt('VT', lab, vSeq) },
      });
    }

    // Invoice number (only rows that already carry one)
    if (inv.number) {
      if (inv.legacyNumber) {
        iSeq = Math.max(iSeq, seqOf(inv.number));
      } else {
        iSeq += 1;
        await prisma.invoice.update({
          where: { id: inv.id },
          data: { legacyNumber: inv.number, number: fmt('INV', lab, iSeq) },
        });
      }
    }

    // Report number (any verified, non-cancelled test → a report exists)
    const hasReport = inv.items.some((it) => it.status === 'VERIFIED' && !it.cancelledAt);
    if (hasReport && inv.status !== 'CANCELLED') {
      if (inv.reportNumber) {
        rSeq = Math.max(rSeq, seqOf(inv.reportNumber));
      } else {
        rSeq += 1;
        await prisma.invoice.update({ where: { id: inv.id }, data: { reportNumber: fmt('REP', lab, rSeq) } });
      }
    }
  }
  await setCounter(tenantId, 'VISIT', vSeq);
  await setCounter(tenantId, 'INVOICE', iSeq);
  await setCounter(tenantId, 'REPORT', rSeq);

  // Tests (TS), in order of their visit's creation.
  const items = await prisma.invoiceItem.findMany({
    where: { invoice: { tenantId } },
    include: { invoice: { select: { createdAt: true } } },
    orderBy: [{ invoice: { createdAt: 'asc' } }, { id: 'asc' }],
  });
  let tSeq = 0;
  for (const it of items) {
    if (it.number) { tSeq = Math.max(tSeq, seqOf(it.number)); continue; }
    tSeq += 1;
    await prisma.invoiceItem.update({ where: { id: it.id }, data: { number: fmt('TS', lab, tSeq) } });
  }
  await setCounter(tenantId, 'TEST', tSeq);

  // Collections / samples (COL), in creation order. The daily `serial` stays as-is.
  const samples = await prisma.sample.findMany({
    where: { invoiceItem: { invoice: { tenantId } } },
    orderBy: { createdAt: 'asc' },
  });
  let cSeq = 0;
  for (const s of samples) {
    if (s.number) { cSeq = Math.max(cSeq, seqOf(s.number)); continue; }
    cSeq += 1;
    await prisma.sample.update({ where: { id: s.id }, data: { number: fmt('COL', lab, cSeq) } });
  }
  await setCounter(tenantId, 'SAMPLE', cSeq);
}

// Trailing numeric block of a formatted id (e.g. REP-01-00042 → 42). Used only
// to keep counters consistent when a row was already migrated.
function seqOf(value: string | null): number {
  if (!value) return 0;
  const m = value.match(/(\d+)$/);
  return m ? Number(m[1]) : 0;
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
