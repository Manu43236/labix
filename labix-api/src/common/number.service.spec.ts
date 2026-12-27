import { NumberService } from './number.service';

function makeService() {
  const store = new Map<string, number>();
  const counter = {
    upsert: jest.fn(async ({ where, create, update }: any) => {
      const key = `${where.scope_entity.scope}:${where.scope_entity.entity}`;
      const next = store.has(key) ? store.get(key)! + (update.value.increment as number) : create.value;
      store.set(key, next);
      return { value: next };
    }),
  };
  const prisma = { counter } as never;
  return new NumberService(prisma);
}

describe('NumberService.format', () => {
  const svc = makeService();

  it('pads lab to 2 and seq to 5 digits', () => {
    expect(svc.format('PATIENT', 1, 1)).toBe('PT-01-00001');
    expect(svc.format('VISIT', 1, 1)).toBe('VT-01-00001');
    expect(svc.format('INVOICE', 1, 23)).toBe('INV-01-00023');
    expect(svc.format('REPORT', 7, 942)).toBe('REP-07-00942');
    expect(svc.format('SAMPLE', 1, 5)).toBe('COL-01-00005');
    expect(svc.format('TEST', 1, 5)).toBe('TS-01-00005');
  });

  it('grows past the minimum width without truncation or wrap', () => {
    expect(svc.format('INVOICE', 100, 100000)).toBe('INV-100-100000');
    expect(svc.format('PATIENT', 9, 99999)).toBe('PT-09-99999');
    expect(svc.format('PATIENT', 9, 100000)).toBe('PT-09-100000');
  });
});

describe('NumberService.nextValue', () => {
  it('increments per (scope, entity) independently', async () => {
    const svc = makeService();
    expect(await svc.nextValue('t1', 'PATIENT')).toBe(1);
    expect(await svc.nextValue('t1', 'PATIENT')).toBe(2);
    expect(await svc.nextValue('t1', 'VISIT')).toBe(1); // separate sequence
    expect(await svc.nextValue('t2', 'PATIENT')).toBe(1); // separate lab
  });

  it('assign composes a full id from the next sequence value', async () => {
    const svc = makeService();
    expect(await svc.assign('INVOICE', 't1', 2)).toBe('INV-02-00001');
    expect(await svc.assign('INVOICE', 't1', 2)).toBe('INV-02-00002');
  });
});
