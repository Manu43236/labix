import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

// Anything with the Counter model — the live client or a transaction client.
type Db = Pick<PrismaService, 'counter'> | Prisma.TransactionClient;

// Entities that carry a per-lab human-facing number.
export type NumberedEntity = 'PATIENT' | 'VISIT' | 'INVOICE' | 'REPORT' | 'SAMPLE' | 'TEST';

export const NUMBER_PREFIX: Record<NumberedEntity, string> = {
  PATIENT: 'PT',
  VISIT: 'VT',
  INVOICE: 'INV',
  REPORT: 'REP',
  SAMPLE: 'COL', // collection/sample number
  TEST: 'TS', // ordered test (invoice item)
};

// Reserved scope for the cross-lab lab-number sequence.
export const GLOBAL_SCOPE = '__global__';
const LAB_ENTITY = 'LAB';

const LAB_MIN_DIGITS = 2; // 01, 02 … grows past 99 naturally
const SEQ_MIN_DIGITS = 5; // 00001 … grows past 99999 naturally

// Zero-pad to at least `min` digits; longer values pass through unchanged, so a
// sequence grows naturally (99999 → 100000) with no truncation or wrap.
function pad(n: number, min: number): string {
  return String(n).padStart(min, '0');
}

// Central numbering authority. Every human-facing id is <PREFIX>-<lab>-<seq>,
// built from race-safe Counter rows (see schema). One place so patients, visits,
// invoices and reports all number the same way.
@Injectable()
export class NumberService {
  constructor(private prisma: PrismaService) {}

  labLabel(labNumber: number): string {
    return pad(labNumber, LAB_MIN_DIGITS);
  }

  format(entity: NumberedEntity, labNumber: number, seq: number): string {
    return `${NUMBER_PREFIX[entity]}-${this.labLabel(labNumber)}-${pad(seq, SEQ_MIN_DIGITS)}`;
  }

  // Atomically take the next value for (scope, entity). The row stores the
  // last-assigned value; the increment-and-return is a single UPDATE, so two
  // concurrent callers always get distinct numbers. First use creates the row.
  async nextValue(scope: string, entity: string, db: Db = this.prisma): Promise<number> {
    const row = await db.counter.upsert({
      where: { scope_entity: { scope, entity } },
      create: { scope, entity, value: 1 },
      update: { value: { increment: 1 } },
    });
    return row.value;
  }

  // Assign the next lab number (cross-lab sequence). Called once per tenant.
  nextLabNumber(db?: Db): Promise<number> {
    return this.nextValue(GLOBAL_SCOPE, LAB_ENTITY, db);
  }

  // The lab's stable number, assigning one if this tenant predates the backfill.
  // ponytail: tiny race only in the pre-backfill window (may skip a lab number);
  // once a tenant has labNumber this is a single read.
  async labNumberFor(tenantId: string): Promise<number> {
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { labNumber: true } });
    if (t?.labNumber != null) return t.labNumber;
    const n = await this.nextLabNumber();
    await this.prisma.tenant.update({ where: { id: tenantId }, data: { labNumber: n } });
    return n;
  }

  // Assign the next formatted id for a numbered entity under a lab.
  async assign(entity: NumberedEntity, tenantId: string, labNumber: number, db?: Db): Promise<string> {
    const seq = await this.nextValue(tenantId, entity, db);
    return this.format(entity, labNumber, seq);
  }
}
