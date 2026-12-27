import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user';
import { Roles } from '../common/roles.decorator';
import { ContainersService } from './containers.service';
import { ContainerSummaryDto, SetTenantContainerDto, SetTestContainerOverrideDto, SetTestContainersDto, UpsertContainerDto } from './dto';

@Controller('containers')
export class ContainersController {
  constructor(private svc: ContainersService) {}

  private tenantOf(user: AuthUser): string {
    if (!user.tenantId) throw new BadRequestException('No tenant context');
    return user.tenantId;
  }

  // ---- Global standard library (Super Admin) ----
  @Get('library')
  @Roles(Role.SUPER_ADMIN)
  listLibrary(@Query('search') search?: string) {
    return this.svc.listLibrary(search);
  }

  @Post('library')
  @Roles(Role.SUPER_ADMIN)
  createLibrary(@Body() dto: UpsertContainerDto, @CurrentUser() user: AuthUser) {
    return this.svc.createLibrary(dto, user.sub);
  }

  @Patch('library/:id')
  @Roles(Role.SUPER_ADMIN)
  updateLibrary(@Param('id') id: string, @Body() dto: UpsertContainerDto, @CurrentUser() user: AuthUser) {
    return this.svc.updateLibrary(id, dto, user.sub);
  }

  @Put('library/:id/test-containers/:masterTestId')
  @Roles(Role.SUPER_ADMIN)
  setTestContainers(@Param('masterTestId') masterTestId: string, @Body() dto: SetTestContainersDto, @CurrentUser() user: AuthUser) {
    return this.svc.setTestContainers(masterTestId, dto, user.sub);
  }

  // ---- Lab view (ADMIN manages; staff read) ----
  // Global (with enabled flag) + lab-own containers. enabledOnly=true for pickers.
  @Get()
  @Roles(Role.ADMIN, Role.MANAGER, Role.RECEPTIONIST, Role.COLLECTOR, Role.TECHNICIAN)
  listForTenant(@CurrentUser() user: AuthUser, @Query('enabledOnly') enabledOnly?: string, @Query('search') search?: string) {
    return this.svc.listForTenant(this.tenantOf(user), { enabledOnly: enabledOnly === 'true', search });
  }

  @Put(':containerId/enabled')
  @Roles(Role.ADMIN)
  setEnabled(@Param('containerId') containerId: string, @Body() dto: SetTenantContainerDto, @CurrentUser() user: AuthUser) {
    return this.svc.setTenantContainer(this.tenantOf(user), containerId, dto, user.sub);
  }

  @Post()
  @Roles(Role.ADMIN)
  createOwn(@Body() dto: UpsertContainerDto, @CurrentUser() user: AuthUser) {
    return this.svc.createOwn(this.tenantOf(user), dto, user.sub);
  }

  @Patch(':id')
  @Roles(Role.ADMIN)
  updateOwn(@Param('id') id: string, @Body() dto: UpsertContainerDto, @CurrentUser() user: AuthUser) {
    return this.svc.updateOwn(this.tenantOf(user), id, dto, user.sub);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  deleteOwn(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.svc.deleteOwn(this.tenantOf(user), id, user.sub);
  }

  // ---- Test ↔ container resolution ----
  // Containers for a test for this lab (default first), override applied. ADMIN
  // uses this in the catalogue; staff read it where needed.
  @Get('test/:masterTestId')
  @Roles(Role.ADMIN, Role.MANAGER, Role.RECEPTIONIST, Role.COLLECTOR, Role.TECHNICIAN)
  testContainers(@Param('masterTestId') masterTestId: string, @CurrentUser() user: AuthUser) {
    return this.svc.resolveTestContainers(masterTestId, this.tenantOf(user));
  }

  @Put('test/:masterTestId/override')
  @Roles(Role.ADMIN)
  overrideDefault(@Param('masterTestId') masterTestId: string, @Body() dto: SetTestContainerOverrideDto, @CurrentUser() user: AuthUser) {
    return this.svc.setTestContainerOverride(this.tenantOf(user), masterTestId, dto, user.sub);
  }

  // ---- Consolidation summary (Came-for-Test / registration) ----
  @Post('summary')
  @Roles(Role.ADMIN, Role.MANAGER, Role.RECEPTIONIST, Role.COLLECTOR)
  summary(@Body() dto: ContainerSummaryDto, @CurrentUser() user: AuthUser) {
    return this.svc.summary(this.tenantOf(user), dto.masterTestIds);
  }
}
