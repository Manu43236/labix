import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

interface AuditEntry {
  tenantId?: string | null;
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  meta?: unknown;
}

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  // Fire-and-forget audit trail. Never throws into the caller's transaction path.
  async log(entry: AuditEntry): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          tenantId: entry.tenantId ?? null,
          userId: entry.userId ?? null,
          action: entry.action,
          entity: entry.entity,
          entityId: entry.entityId ?? null,
          meta: entry.meta ? JSON.stringify(entry.meta) : null,
        },
      });
    } catch {
      // ponytail: audit failures must not break the business action
    }
  }

  async list(tenantId: string | null, page = 1, limit = 50) {
    const where = tenantId ? { tenantId } : {};
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { user: { select: { name: true, role: true } } },
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total };
  }
}
