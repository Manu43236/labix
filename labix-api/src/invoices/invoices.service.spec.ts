import { InvoiceStatus } from '@prisma/client';
import { InvoicesService } from './invoices.service';

// Capture the `where` passed to findMany so we can assert how the status filter
// is translated to Prisma conditions. Only findAll is exercised here.
function makeService() {
  let lastWhere: Record<string, unknown> | undefined;
  const invoice = {
    findMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) => {
      lastWhere = where;
      return [];
    }),
    count: jest.fn(async () => 0),
  };
  const prisma = { invoice };
  const numbers = {
    labNumberFor: jest.fn(async () => 1),
    assign: jest.fn(async () => 'VT-01-00001'),
  };
  const service = new InvoicesService(prisma as never, { log: jest.fn() } as never, numbers as never);
  return { service, getWhere: () => lastWhere! };
}

describe('InvoicesService.findAll status filtering', () => {
  it('no status → only tenant scope, no AND group', async () => {
    const { service, getWhere } = makeService();
    await service.findAll('t1', undefined, undefined, 1, 20);
    expect(getWhere()).toEqual({ tenantId: 't1' });
  });

  it('single legacy status stays backwards compatible', async () => {
    const { service, getWhere } = makeService();
    await service.findAll('t1', 'PAID', undefined, 1, 20);
    expect(getWhere().AND).toEqual([{ OR: [{ status: { in: [InvoiceStatus.PAID] } }] }]);
  });

  it('multiple statuses are OR-combined into a single IN', async () => {
    const { service, getWhere } = makeService();
    await service.findAll('t1', 'PAID,PARTIAL', undefined, 1, 20);
    expect(getWhere().AND).toEqual([
      { OR: [{ status: { in: [InvoiceStatus.PAID, InvoiceStatus.PARTIAL] } }] },
    ]);
  });

  it('NO_INVOICE derived token means unnumbered and not cancelled', async () => {
    const { service, getWhere } = makeService();
    await service.findAll('t1', 'NO_INVOICE,PAID', undefined, 1, 20);
    expect(getWhere().AND).toEqual([
      {
        OR: [
          { status: { in: [InvoiceStatus.PAID] } },
          { number: null, status: { not: InvoiceStatus.CANCELLED } },
        ],
      },
    ]);
  });

  it('status and search become separate AND groups', async () => {
    const { service, getWhere } = makeService();
    await service.findAll('t1', 'PAID', 'ravi', 1, 20);
    const and = getWhere().AND as Array<Record<string, unknown>>;
    expect(and).toHaveLength(2);
    expect(and[0]).toEqual({ OR: [{ status: { in: [InvoiceStatus.PAID] } }] });
    expect(and[1]).toHaveProperty('OR');
  });

  it('unknown tokens are ignored (empty → all)', async () => {
    const { service, getWhere } = makeService();
    await service.findAll('t1', 'BOGUS', undefined, 1, 20);
    expect(getWhere()).toEqual({ tenantId: 't1' });
  });
});
