import { BadRequestException, Controller, Get } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user';
import { Roles } from '../common/roles.decorator';
import { AnalyticsService } from './analytics.service';

@Controller('analytics')
export class AnalyticsController {
  constructor(private analytics: AnalyticsService) {}

  @Get('dashboard')
  @Roles(Role.ADMIN, Role.MANAGER, Role.RECEPTIONIST, Role.COLLECTOR, Role.TECHNICIAN, Role.PATHOLOGIST)
  dashboard(@CurrentUser() user: AuthUser) {
    if (!user.tenantId) throw new BadRequestException('No tenant context');
    return this.analytics.tenantDashboard(user.tenantId, user.role);
  }

  @Get('platform')
  @Roles(Role.SUPER_ADMIN)
  platform() {
    return this.analytics.platformOverview();
  }
}
