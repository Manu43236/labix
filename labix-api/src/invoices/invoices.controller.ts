import { BadRequestException, Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user';
import { paginated } from '../common/api-response';
import { Roles } from '../common/roles.decorator';
import { AddPaymentDto, CancelDto, CreateInvoiceDto } from './dto';
import { InvoicesService } from './invoices.service';

@Controller('invoices')
@Roles(Role.ADMIN, Role.MANAGER, Role.RECEPTIONIST)
export class InvoicesController {
  constructor(private invoices: InvoicesService) {}

  private tenantOf(user: AuthUser): string {
    if (!user.tenantId) throw new BadRequestException('No tenant context');
    return user.tenantId;
  }

  @Post()
  create(@Body() dto: CreateInvoiceDto, @CurrentUser() user: AuthUser) {
    return this.invoices.create(this.tenantOf(user), dto, user.sub);
  }

  @Get()
  async findAll(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('invoiced') invoiced?: string,
  ) {
    const { items, total } = await this.invoices.findAll(
      this.tenantOf(user),
      status,
      search,
      Number(page),
      Number(limit),
      invoiced === 'true',
    );
    return paginated(items, total, Number(page), Number(limit));
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.invoices.findOne(this.tenantOf(user), id);
  }

  @Post(':id/payments')
  addPayment(@Param('id') id: string, @Body() dto: AddPaymentDto, @CurrentUser() user: AuthUser) {
    return this.invoices.addPayment(this.tenantOf(user), id, dto, user.sub);
  }

  // Cancel the whole invoice/order. ADMIN/MANAGER/RECEPTIONIST only (controller
  // @Roles) — Lab Technicians cannot reach this.
  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Body() dto: CancelDto, @CurrentUser() user: AuthUser) {
    return this.invoices.cancel(this.tenantOf(user), id, dto, user.sub);
  }

  // Cancel a single test on an invoice.
  @Post('items/:itemId/cancel')
  cancelItem(@Param('itemId') itemId: string, @Body() dto: CancelDto, @CurrentUser() user: AuthUser) {
    return this.invoices.cancelItem(this.tenantOf(user), itemId, dto, user.sub);
  }
}
