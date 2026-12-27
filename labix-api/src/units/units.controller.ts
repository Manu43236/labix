import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user';
import { Roles } from '../common/roles.decorator';
import { UpsertUnitDto } from './dto';
import { UnitsService } from './units.service';

@Controller('units')
export class UnitsController {
  constructor(private svc: UnitsService) {}

  private tenantOf(user: AuthUser): string {
    if (!user.tenantId) throw new BadRequestException('No tenant context');
    return user.tenantId;
  }

  // Dropdown source (catalogue): global + lab's own, active by default.
  // SUPER_ADMIN gets the global list (its catalogue edits global tests).
  @Get()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.TECHNICIAN)
  list(@CurrentUser() user: AuthUser, @Query('activeOnly') activeOnly?: string) {
    const active = activeOnly !== 'false';
    if (user.role === Role.SUPER_ADMIN || !user.tenantId) return this.svc.listGlobal(active);
    return this.svc.listForTenant(user.tenantId, active);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  create(@Body() dto: UpsertUnitDto, @CurrentUser() user: AuthUser) {
    if (user.role === Role.SUPER_ADMIN) return this.svc.createGlobal(dto, user.sub);
    return this.svc.createForTenant(this.tenantOf(user), dto, user.sub);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  update(@Param('id') id: string, @Body() dto: UpsertUnitDto, @CurrentUser() user: AuthUser) {
    return this.svc.update(id, user.role === Role.SUPER_ADMIN ? null : this.tenantOf(user), dto, user.sub);
  }

  @Put(':id/active')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  setActive(@Param('id') id: string, @Body('active') active: boolean, @CurrentUser() user: AuthUser) {
    return this.svc.setActive(id, user.role === Role.SUPER_ADMIN ? null : this.tenantOf(user), active, user.sub);
  }
}
