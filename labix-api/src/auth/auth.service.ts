import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/current-user';
import { AdminLoginDto, LabLoginDto } from './dto';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
  ) {}

  async adminLogin(dto: AdminLoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user || !user.passwordHash || user.role !== Role.SUPER_ADMIN || !user.active) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const okPw = await bcrypt.compare(dto.password, user.passwordHash);
    if (!okPw) throw new UnauthorizedException('Invalid credentials');
    return this.issue(user.id, user.role, null, user.name);
  }

  async labLogin(dto: LabLoginDto) {
    const code = dto.tenantCode.toUpperCase();

    // Reserved platform code (exactly 000000) authenticates the Super Admin by
    // mobile + PIN. Kept deliberately indistinguishable from a failed tenant login.
    if (code === '000000') {
      return this.platformLogin(dto);
    }

    const tenant = await this.prisma.tenant.findUnique({ where: { code } });
    if (!tenant || !tenant.active) throw new UnauthorizedException('Invalid lab code or credentials');

    const user = await this.prisma.user.findFirst({
      where: { tenantId: tenant.id, mobile: dto.mobile, active: true },
    });
    if (!user || !user.pinHash) throw new UnauthorizedException('Invalid lab code or credentials');

    const okPin = await bcrypt.compare(dto.pin, user.pinHash);
    if (!okPin) throw new UnauthorizedException('Invalid lab code or credentials');

    return this.issue(user.id, user.role, tenant.id, user.name, tenant.name, tenant.code);
  }

  // Super Admin via the reserved all-zero code. Same generic errors as tenant login.
  private async platformLogin(dto: LabLoginDto) {
    const admin = await this.prisma.user.findFirst({
      where: { role: Role.SUPER_ADMIN, mobile: dto.mobile, active: true },
    });
    if (!admin || !admin.pinHash) throw new UnauthorizedException('Invalid lab code or credentials');
    const okPin = await bcrypt.compare(dto.pin, admin.pinHash);
    if (!okPin) throw new UnauthorizedException('Invalid lab code or credentials');
    return this.issue(admin.id, admin.role, null, admin.name);
  }

  private async issue(
    sub: string,
    role: Role,
    tenantId: string | null,
    name: string,
    tenantName?: string,
    tenantCode?: string,
  ) {
    const payload: AuthUser = { sub, role, tenantId, name };
    const token = await this.jwt.signAsync(payload);
    return {
      token,
      user: { id: sub, name, role, tenantId, tenantName: tenantName ?? null, tenantCode: tenantCode ?? null },
    };
  }

  async me(user: AuthUser) {
    const u = await this.prisma.user.findUnique({
      where: { id: user.sub },
      include: { tenant: { select: { name: true, code: true } } },
    });
    if (!u) throw new UnauthorizedException();
    return {
      id: u.id,
      name: u.name,
      role: u.role,
      tenantId: u.tenantId,
      tenantName: u.tenant?.name ?? null,
      tenantCode: u.tenant?.code ?? null,
    };
  }
}
