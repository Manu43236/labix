import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user';
import { paginated } from '../common/api-response';
import { Roles } from '../common/roles.decorator';
import { CreateCategoryDto, CreateMasterTestDto, SetTenantTestDto, UpdateMasterTestDto, UpsertLabTestDto } from './dto';
import { MasterTestsService } from './master-tests.service';

@Controller('master-tests')
export class MasterTestsController {
  constructor(private svc: MasterTestsService) {}

  private tenantOf(user: AuthUser): string {
    if (!user.tenantId) throw new BadRequestException('No tenant context');
    return user.tenantId;
  }

  // ---- Global library: Super Admin ----
  @Get('categories')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  listCategories() {
    return this.svc.listCategories();
  }

  @Post('categories')
  @Roles(Role.SUPER_ADMIN)
  createCategory(@Body() dto: CreateCategoryDto) {
    return this.svc.createCategory(dto);
  }

  @Get('library')
  @Roles(Role.SUPER_ADMIN)
  async listLibrary(@Query('search') search?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    const res = await this.svc.listMasterTests(search, Number(page) || 1, limit ? Number(limit) : undefined);
    return limit ? paginated(res.items, res.total, Number(page) || 1, Number(limit)) : res.items;
  }

  @Post('library')
  @Roles(Role.SUPER_ADMIN)
  createMasterTest(@Body() dto: CreateMasterTestDto, @CurrentUser() user: AuthUser) {
    return this.svc.createMasterTest(dto, user.sub);
  }

  @Patch('library/:id')
  @Roles(Role.SUPER_ADMIN)
  updateMasterTest(@Param('id') id: string, @Body() dto: UpdateMasterTestDto, @CurrentUser() user: AuthUser) {
    return this.svc.updateMasterTest(id, dto, user.sub);
  }

  // ---- Tenant catalog: ADMIN enable/disable + price ----
  @Get('catalog')
  @Roles(Role.ADMIN)
  async catalog(
    @CurrentUser() user: AuthUser,
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('source') source?: string,
    @Query('enabledOnly') enabledOnly?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const res = await this.svc.catalogForTenant(this.tenantOf(user), {
      search,
      category,
      source,
      enabledOnly: enabledOnly === 'true',
      page: Number(page) || 1,
      limit: limit ? Number(limit) : undefined,
    });
    return limit ? paginated(res.items, res.total, Number(page) || 1, Number(limit)) : res.items;
  }

  @Put('catalog/:masterTestId')
  @Roles(Role.ADMIN)
  setTenantTest(
    @Param('masterTestId') masterTestId: string,
    @Body() dto: SetTenantTestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.setTenantTest(this.tenantOf(user), masterTestId, dto, user.sub);
  }

  // ---- Enabled tests: pick-list for invoicing (reception + admin) ----
  @Get('enabled')
  @Roles(Role.ADMIN, Role.MANAGER, Role.RECEPTIONIST, Role.COLLECTOR)
  enabled(@CurrentUser() user: AuthUser) {
    return this.svc.enabledForTenant(this.tenantOf(user));
  }
  @Get("lab-categories")
  @Roles(Role.ADMIN, Role.MANAGER)
  labCategories(@CurrentUser() user: AuthUser) { return this.svc.listLabCategories(this.tenantOf(user)); }

  @Post("lab-categories")
  @Roles(Role.ADMIN)
  createLabCategory(@Body() dto: CreateCategoryDto, @CurrentUser() user: AuthUser) { return this.svc.createLabCategory(this.tenantOf(user), user.sub, dto); }

  @Post("lab-tests")
  @Roles(Role.ADMIN)
  createLabTest(@Body() dto: UpsertLabTestDto, @CurrentUser() user: AuthUser) { return this.svc.createLabTest(this.tenantOf(user), user.sub, dto); }

  @Patch("lab-tests/:id")
  @Roles(Role.ADMIN)
  updateLabTest(@Param("id") id: string, @Body() dto: UpsertLabTestDto, @CurrentUser() user: AuthUser) { return this.svc.updateLabTest(this.tenantOf(user), user.sub, id, dto); }

  @Delete("lab-tests/:id")
  @Roles(Role.ADMIN)
  deleteLabTest(@Param("id") id: string, @CurrentUser() user: AuthUser) { return this.svc.deleteLabTest(this.tenantOf(user), user.sub, id); }
}
