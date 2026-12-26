import { InvoiceStatus } from '@prisma/client';

// Pure money math for cancellation. Kept separate from the service so the
// refund/total/status rules can be unit-tested without a database.
// All amounts are paise (integers).

export interface CancelItem {
  price: number;
  cancelledAt: Date | null;
}

// Totals of the tests still active (not cancelled). Discount is clamped so the
// total never goes negative when tests are removed.
export function activeTotals(
  items: CancelItem[],
  discount: number,
): { subtotal: number; discount: number; total: number } {
  const subtotal = items.filter((i) => !i.cancelledAt).reduce((s, i) => s + i.price, 0);
  const clampedDiscount = Math.min(discount, subtotal);
  return { subtotal, discount: clampedDiscount, total: subtotal - clampedDiscount };
}

// Overpayment to refund once the new (reduced) total is known.
export function refundFor(paid: number, newTotal: number): number {
  return Math.max(0, paid - newTotal);
}

export function statusFor(total: number, paid: number, anyActive: boolean): InvoiceStatus {
  if (!anyActive) return InvoiceStatus.CANCELLED;
  if (paid >= total) return InvoiceStatus.PAID;
  if (paid > 0) return InvoiceStatus.PARTIAL;
  return InvoiceStatus.UNPAID;
}
