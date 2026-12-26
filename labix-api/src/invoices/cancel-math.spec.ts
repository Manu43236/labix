import { InvoiceStatus } from '@prisma/client';
import { activeTotals, refundFor, statusFor } from './cancel-math';

const item = (price: number, cancelled = false) => ({ price, cancelledAt: cancelled ? new Date() : null });

describe('cancel-math', () => {
  describe('activeTotals', () => {
    it('sums only active tests', () => {
      const t = activeTotals([item(300), item(100, true), item(200)], 0);
      expect(t.subtotal).toBe(500);
      expect(t.total).toBe(500);
    });

    it('clamps discount so the total never goes negative', () => {
      // 1000 discount, but only 400 of tests remain active
      const t = activeTotals([item(400), item(600, true)], 1000);
      expect(t.subtotal).toBe(400);
      expect(t.discount).toBe(400);
      expect(t.total).toBe(0);
    });
  });

  describe('refundFor', () => {
    it('refunds the overpayment when the new total drops below paid', () => {
      // fully paid 500, one 200 test cancelled → new total 300 → refund 200
      expect(refundFor(500, 300)).toBe(200);
    });

    it('is zero when nothing was overpaid', () => {
      expect(refundFor(0, 300)).toBe(0);
      expect(refundFor(100, 300)).toBe(0);
    });

    it('refunds everything on a full cancel (new total 0)', () => {
      expect(refundFor(500, 0)).toBe(500);
    });
  });

  describe('statusFor', () => {
    it('is CANCELLED when no tests remain active', () => {
      expect(statusFor(0, 0, false)).toBe(InvoiceStatus.CANCELLED);
    });
    it('is PAID when paid covers the total', () => {
      expect(statusFor(300, 300, true)).toBe(InvoiceStatus.PAID);
    });
    it('is PARTIAL when some but not all is paid', () => {
      expect(statusFor(300, 100, true)).toBe(InvoiceStatus.PARTIAL);
    });
    it('is UNPAID when nothing is paid', () => {
      expect(statusFor(300, 0, true)).toBe(InvoiceStatus.UNPAID);
    });
  });
});
