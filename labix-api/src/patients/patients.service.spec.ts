import { ConflictException } from '@nestjs/common';
import { PatientsService } from './patients.service';
import { CreatePatientDto } from './dto';

// In-memory Patient table keyed by nothing unique on mobile — several rows may
// share (tenantId, mobile), which is the whole point of the family feature.
function makeService() {
  const rows: any[] = [];
  let seq = 0;

  const patient = {
    findMany: jest.fn(async ({ where }: { where: { tenantId: string; mobile?: string } }) =>
      rows.filter((r) => r.tenantId === where.tenantId && (where.mobile === undefined || r.mobile === where.mobile)),
    ),
    create: jest.fn(async ({ data }: { data: any }) => {
      const row = { id: `p${++seq}`, createdAt: new Date(), ...data };
      rows.push(row);
      return row;
    }),
  };

  const prisma = { patient };
  const audit = { log: jest.fn(async () => undefined) };
  let n = 0;
  const numbers = {
    labNumberFor: jest.fn(async () => 1),
    assign: jest.fn(async () => `PT-01-${String(++n).padStart(5, '0')}`),
  };
  const service = new PatientsService(prisma as never, audit as never, numbers as never);
  return { service, rows, patient, numbers };
}

const dto = (over: Partial<CreatePatientDto> = {}): CreatePatientDto => ({
  name: 'Ramesh Kumar',
  mobile: '9000000001',
  gender: 'MALE' as never,
  age: 45,
  ...over,
});

describe('PatientsService — family shared mobile', () => {
  it('registers a second, different member on the same mobile in the same tenant', async () => {
    const { service, rows } = makeService();
    await service.create('t1', dto({ name: 'Ramesh Kumar', gender: 'MALE' as never, age: 45 }), 'actor');
    // wife on the same number — must succeed, no conflict
    const wife = await service.create('t1', dto({ name: 'Sita Devi', gender: 'FEMALE' as never, age: 40 }), 'actor');
    expect(wife.id).toBeDefined();
    expect(rows.filter((r) => r.tenantId === 't1' && r.mobile === '9000000001')).toHaveLength(2);
  });

  it('lookup returns an array of all members on the number', async () => {
    const { service } = makeService();
    await service.create('t1', dto({ name: 'Ramesh Kumar', gender: 'MALE' as never, age: 45 }), 'actor');
    await service.create('t1', dto({ name: 'Sita Devi', gender: 'FEMALE' as never, age: 40 }), 'actor');
    const found = await service.findManyByMobile('t1', '9000000001');
    expect(Array.isArray(found)).toBe(true);
    expect(found).toHaveLength(2);
  });

  it('soft-warns (409) on a likely duplicate, and allows it with force', async () => {
    const { service } = makeService();
    await service.create('t1', dto({ name: 'Ramesh Kumar', gender: 'MALE' as never, age: 45 }), 'actor');
    // same person again (name/gender match, age within ±2) → blocked without force
    await expect(
      service.create('t1', dto({ name: 'ramesh kumar', gender: 'MALE' as never, age: 46 }), 'actor'),
    ).rejects.toBeInstanceOf(ConflictException);
    // confirmed add anyway
    const forced = await service.create(
      't1',
      dto({ name: 'ramesh kumar', gender: 'MALE' as never, age: 46, force: true }),
      'actor',
    );
    expect(forced.id).toBeDefined();
  });

  it('does not persist the transient force flag', async () => {
    const { service, rows } = makeService();
    await service.create('t1', dto({ force: true }), 'actor');
    expect(rows[0]).not.toHaveProperty('force');
  });

  it('keeps tenants isolated — same mobile in another tenant is not a duplicate', async () => {
    const { service, rows } = makeService();
    await service.create('t1', dto({ name: 'Ramesh Kumar', gender: 'MALE' as never, age: 45 }), 'actor');
    // identical person data but different tenant → must succeed (no cross-tenant dedup)
    const other = await service.create('t2', dto({ name: 'Ramesh Kumar', gender: 'MALE' as never, age: 45 }), 'actor');
    expect(other.id).toBeDefined();
    expect(rows.filter((r) => r.mobile === '9000000001')).toHaveLength(2);
    // lookup in t2 only sees t2's row
    expect(await service.findManyByMobile('t2', '9000000001')).toHaveLength(1);
  });
});
