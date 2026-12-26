import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user';
import { paginated } from '../common/api-response';
import { Roles } from '../common/roles.decorator';
import { CreateUserDto, UpdateUserDto } from './dto';
import { UsersService } from './users.service';

// Tenant Admin manages their own lab's staff.
@Controller('users')
@Roles(Role.ADMIN)
export class UsersController {
  constructor(private users: UsersService) {}

  private tenantOf(user: AuthUser): string {
    if (!user.tenantId) throw new BadRequestException('No tenant context');
    return user.tenantId;
  }

  @Post()
  create(@Body() dto: CreateUserDto, @CurrentUser() user: AuthUser) {
    return this.users.create(this.tenantOf(user), dto, user.sub);
  }

  @Get()
  async findAll(@CurrentUser() user: AuthUser, @Query('page') page?: string, @Query('limit') limit?: string) {
    const res = await this.users.findAll(this.tenantOf(user), Number(page) || 1, limit ? Number(limit) : undefined);
    return limit ? paginated(res.items, res.total, Number(page) || 1, Number(limit)) : res.items;
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateUserDto, @CurrentUser() user: AuthUser) {
    return this.users.update(this.tenantOf(user), id, dto, user.sub);
  }
}
