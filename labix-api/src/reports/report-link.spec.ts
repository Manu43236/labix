import { createHash } from 'crypto';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { InvoiceStatus } from '@prisma/client';
import { ReportsService } from './reports.service';

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const TOKEN = 'abc123token';

// Fake Prisma: the gate lookup uses `select`; the report build uses `include`.
// Returning null for the build lookup forces a NotFound *after* the gates pass,
// which lets us prove a valid link clears every gate.
function service(row: Record<string, unknown> | null) {
  const prisma = {
    invoice: {
      findFirst: jest.fn((args: { include?: unknown }) => (args.include ? null : row)),
      update: jest.fn(),
    },
  };
  const config = { get: () => 'http://web' };
  const audit = { log: jest.fn() };
  return new ReportsService(prisma as never, config as never, audit as never);
}

const base = {
  id: 'inv1',
  status: InvoiceStatus.PAID,
  reportNumber: 'REP-1',
  reportTokenHash: sha256(TOKEN),
  reportTokenExpiresAt: new Date(Date.now() + 86_400_000),
  reportTokenRevokedAt: null,
};

describe('ReportsService.forToken gating', () => {
  it('rejects a revoked hardened link', async () => {
    await expect(service({ ...base, reportTokenRevokedAt: new Date() }).forToken(TOKEN)).rejects.toThrow(/revoked/i);
  });

  it('rejects an expired hardened link', async () => {
    await expect(service({ ...base, reportTokenExpiresAt: new Date(Date.now() - 1000) }).forToken(TOKEN)).rejects.toThrow(/expired/i);
  });

  it('stays locked until fully paid', async () => {
    await expect(service({ ...base, status: InvoiceStatus.PARTIAL }).forToken(TOKEN)).rejects.toThrow(/fully paid/i);
  });

  it('refuses when no verified report exists yet', async () => {
    await expect(service({ ...base, reportNumber: null }).forToken(TOKEN)).rejects.toThrow(/not ready/i);
  });

  it('passes all gates for a valid paid + verified link (then builds)', async () => {
    // Gates clear → build() runs and returns NotFound (fake), proving gates passed.
    await expect(service({ ...base }).forToken(TOKEN)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('does not expire/revoke a legacy plaintext link (no hash match)', async () => {
    const legacy = { ...base, reportTokenHash: null, reportTokenRevokedAt: new Date(), reportTokenExpiresAt: new Date(0) };
    // Revoke/expiry are skipped for legacy tokens; only paid+verified gates apply.
    await expect(service(legacy).forToken(TOKEN)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('404s an unknown token', async () => {
    await expect(service(null).forToken('nope')).rejects.toBeInstanceOf(NotFoundException);
  });

  // Guard against a regression that throws the wrong type for locked reports.
  it('uses ForbiddenException (not NotFound) for locked reports', async () => {
    await expect(service({ ...base, status: InvoiceStatus.UNPAID }).forToken(TOKEN)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
