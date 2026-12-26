import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user';
import { paginated } from '../common/api-response';
import { Roles } from '../common/roles.decorator';
import { CreateTenantDto, UpdateTenantDto } from './dto';
import { TenantsService } from './tenants.service';

// Super Admin only. No tenant self-registration.
@Controller('tenants')
@Roles(Role.SUPER_ADMIN)
export class TenantsController {
  constructor(private tenants: TenantsService) {}

  @Post()
  create(@Body() dto: CreateTenantDto, @CurrentUser() user: AuthUser) {
    return this.tenants.create(dto, user.sub);
  }

  @Get()
  async findAll(@Query('page') page?: string, @Query('limit') limit?: string) {
    const res = await this.tenants.findAll(Number(page) || 1, limit ? Number(limit) : undefined);
    return limit ? paginated(res.items, res.total, Number(page) || 1, Number(limit)) : res.items;
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.tenants.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateTenantDto, @CurrentUser() user: AuthUser) {
    return this.tenants.update(id, dto, user.sub);
  }
}
