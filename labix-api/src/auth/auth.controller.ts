import { Body, Controller, Get, Post } from '@nestjs/common';
import { AuthUser, CurrentUser } from '../common/current-user';
import { Public } from '../common/roles.decorator';
import { AuthService } from './auth.service';
import { AdminLoginDto, LabLoginDto } from './dto';

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  @Public()
  @Post('login/admin')
  adminLogin(@Body() dto: AdminLoginDto) {
    return this.auth.adminLogin(dto);
  }

  @Public()
  @Post('login')
  labLogin(@Body() dto: LabLoginDto) {
    return this.auth.labLogin(dto);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user);
  }
}
