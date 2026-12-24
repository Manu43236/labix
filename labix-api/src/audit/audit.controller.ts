import { Controller, Get, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user';
import { paginated } from '../common/api-response';
import { Roles } from '../common/roles.decorator';
import { AuditService } from './audit.service';

@Controller('audit')
@Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
export class AuditController {
  constructor(private audit: AuditService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query('page') page = '1', @Query('limit') limit = '50') {
    // Super Admin sees global trail; tenant admin sees only their tenant.
    const scope = user.role === Role.SUPER_ADMIN ? null : user.tenantId;
    const { items, total } = await this.audit.list(scope, Number(page), Number(limit));
    return paginated(items, total, Number(page), Number(limit));
  }
}
