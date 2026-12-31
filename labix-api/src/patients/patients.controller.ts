import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user';
import { paginated } from '../common/api-response';
import { Roles } from '../common/roles.decorator';
import { CreatePatientDto, UpdatePatientDto } from './dto';
import { PatientsService } from './patients.service';

@Controller('patients')
@Roles(Role.ADMIN, Role.MANAGER, Role.RECEPTIONIST)
export class PatientsController {
  constructor(private patients: PatientsService) {}

  private tenantOf(user: AuthUser): string {
    if (!user.tenantId) throw new BadRequestException('No tenant context');
    return user.tenantId;
  }

  @Post()
  create(@Body() dto: CreatePatientDto, @CurrentUser() user: AuthUser) {
    return this.patients.create(this.tenantOf(user), dto, user.sub);
  }

  // Returns ALL patients on this mobile (family members), not just one.
  // COLLECTOR may look up (New Collection patient step) but not list/edit patients.
  @Get('lookup')
  @Roles(Role.ADMIN, Role.MANAGER, Role.RECEPTIONIST, Role.COLLECTOR)
  lookup(@Query('mobile') mobile: string, @CurrentUser() user: AuthUser) {
    return this.patients.findManyByMobile(this.tenantOf(user), mobile);
  }

  @Get()
  async findAll(
    @CurrentUser() user: AuthUser,
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    const { items, total } = await this.patients.findAll(this.tenantOf(user), search, Number(page), Number(limit));
    return paginated(items, total, Number(page), Number(limit));
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.patients.findOne(this.tenantOf(user), id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePatientDto, @CurrentUser() user: AuthUser) {
    return this.patients.update(this.tenantOf(user), id, dto, user.sub);
  }
}
