import { BadRequestException, Controller, Get, Param, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user';
import { paginated } from '../common/api-response';
import { Public, Roles } from '../common/roles.decorator';
import { InvoicesService } from '../invoices/invoices.service';
import { ReportsService } from './reports.service';

// Reports roles — the same staff who may view a report may list them. COLLECTOR
// is intentionally excluded (matches the single-report view roles; no widening).
const REPORT_ROLES = [Role.ADMIN, Role.MANAGER, Role.RECEPTIONIST, Role.TECHNICIAN, Role.PATHOLOGIST];

@Controller('reports')
export class ReportsController {
  constructor(
    private reports: ReportsService,
    private invoices: InvoicesService,
  ) {}

  // Reports list: every visit with a releasable report (≥1 verified test),
  // including unpaid visits that have no invoice yet. Paginated + searchable,
  // reusing the invoices query so counts/filters/search stay consistent.
  @Get()
  @Roles(...REPORT_ROLES)
  async list(
    @CurrentUser() user: AuthUser,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    if (!user.tenantId) throw new BadRequestException('No tenant context');
    const { items, total } = await this.invoices.findAll(
      user.tenantId,
      status,
      search,
      Number(page),
      Number(limit),
      false,
      true, // reported — includes verified-but-unpaid visits
    );
    return paginated(items, total, Number(page), Number(limit));
  }

  // Authenticated staff preview (any status; UI respects the `locked` flag).
  @Get('invoice/:invoiceId')
  @Roles(...REPORT_ROLES)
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
