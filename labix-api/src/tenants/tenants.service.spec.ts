import { ConflictException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { TenantsService, generateLabCode } from './tenants.service';
import { CreateTenantDto } from './dto';

// Minimal stubs — we only exercise the lab-code generation/immutability logic.
function makeService() {
  const created: Array<{ id: string; code: string }> = [];

  const tenant = {
    create: jest.fn(async ({ data }: { data: { code: string } }) => {
      const row = { id: `t${created.length + 1}`, code: data.code };
      created.push(row);
      return row;
    }),
    update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 't1', ...data })),
    findUnique: jest.fn(async () => ({ id: 't1', code: 'A3K9Q2', name: 'Lab', users: [], _count: {} })),
  };
  const user = { create: jest.fn(async () => ({ id: 'u1' })) };
  // New labs get the shared master library enabled by default (see create()).
  const masterTest = { findMany: jest.fn(async () => [] as Array<{ id: string; basePrice: number }>) };
  const tenantTest = { createMany: jest.fn(async () => ({ count: 0 })) };

  const prisma = {
    tenant,
    user,
    masterTest,
    tenantTest,
    $transaction: jest.fn(async (cb: (tx: unknown) => unknown) => cb({ tenant, user, masterTest, tenantTest })),
  };
  const audit = { log: jest.fn(async () => undefined) };
  let labSeq = 0;
  const numbers = { nextLabNumber: jest.fn(async () => ++labSeq) };

  const service = new TenantsService(prisma as never, audit as never, numbers as never);
  return { service, prisma, tenant, user, audit, numbers, created };
}

const baseDto: CreateTenantDto = {
  name: 'Vizag Diagnostics',
  admin: { name: 'Admin', mobile: '9999999999', pin: '1234' },
};

function collisionError(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
    meta: { target: ['code'] },
  });
}

describe('TenantsService lab code', () => {
  it('generates a 6-char uppercase alphanumeric code with a letter and a digit, never 000000', () => {
    for (let i = 0; i < 5000; i++) {
      const code = generateLabCode();
      expect(code).toMatch(/^[A-Z0-9]{6}$/);
      expect(code).toMatch(/[A-Z]/);
      expect(code).toMatch(/[0-9]/);
      expect(code).not.toBe('000000');
      expect(/^0+$/.test(code)).toBe(false);
    }
  });

  it('retries with a fresh code on a P2002 collision and succeeds', async () => {
    const { service, tenant, created } = makeService();
    // Only the first insert collides; the default impl then records a code.
    tenant.create.mockImplementationOnce(async () => {
      throw collisionError();
    });

    const result = await service.create(baseDto, 'actor');
    expect(result).toBeDefined();
    expect(created.length).toBe(1); // one successful insert after the failed attempt
    expect(created[0].code).toMatch(/^[A-Z0-9]{6}$/);
    expect(tenant.create).toHaveBeenCalledTimes(2);
  });

  it('fails clearly when it cannot allocate a unique code within the attempt budget', async () => {
    const { service, tenant } = makeService();
    tenant.create.mockImplementation(async () => {
      throw collisionError();
    });
    await expect(service.create(baseDto, 'actor')).rejects.toBeInstanceOf(ConflictException);
  });

  it('ignores a client-supplied code — generation cannot be overridden', async () => {
    const { service, created } = makeService();
    await service.create({ ...baseDto, code: 'HACK01' } as CreateTenantDto & { code: string }, 'actor');
    expect(created[0].code).not.toBe('HACK01');
    expect(created[0].code).toMatch(/^[A-Z0-9]{6}$/);
  });

  it('never writes code on update, even if a caller smuggles one in', async () => {
    const { service, tenant } = makeService();
    await service.update('t1', { name: 'New', code: 'CHANGED' } as never, 'actor');
    const data = tenant.update.mock.calls[0][0].data;
    expect(data).not.toHaveProperty('code');
    expect(data).toEqual({ name: 'New' });
  });
});
