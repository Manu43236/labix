import { BadRequestException, Controller, Get, Param } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user';
import { Public, Roles } from '../common/roles.decorator';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private reports: ReportsService) {}

  // Authenticated staff preview (any status; UI respects the `locked` flag).
  @Get('invoice/:invoiceId')
  @Roles(Role.ADMIN, Role.MANAGER, Role.RECEPTIONIST, Role.TECHNICIAN, Role.PATHOLOGIST)
  forInvoice(@Param('invoiceId') invoiceId: string, @CurrentUser() user: AuthUser) {
    if (!user.tenantId) throw new BadRequestException('No tenant context');
    return this.reports.forInvoice(user.tenantId, invoiceId);
  }

  // Public shareable link — 403 until the invoice is fully paid.
  @Public()
  @Get('public/:token')
  forToken(@Param('token') token: string) {
    return this.reports.forToken(token);
  }
}
