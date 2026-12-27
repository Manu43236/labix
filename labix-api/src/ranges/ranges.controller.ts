import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user';
import { Roles } from '../common/roles.decorator';
import { SetRangesDto } from './dto';
import { RangesService } from './ranges.service';

@Controller('ranges')
export class RangesController {
  constructor(private svc: RangesService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.TECHNICIAN, Role.PATHOLOGIST)
  list(@Query('parameterId') parameterId?: string, @Query('masterTestId') masterTestId?: string) {
    return this.svc.list(parameterId, masterTestId);
  }

  @Put()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  replace(@Body() dto: SetRangesDto, @CurrentUser() user: AuthUser) {
    return this.svc.replace(dto, user.sub, user.tenantId);
  }
}
