import { BadRequestException, Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user';
import { paginated } from '../common/api-response';
import { Roles } from '../common/roles.decorator';
import { AddSamplesDto, CollectDto, CollectGroupDto, CollectSampleDto, EnterResultDto, NewCollectionDto, RejectSampleDto, SendBackDto } from './dto';
import { WorkflowService } from './workflow.service';

@Controller('workflow')
export class WorkflowController {
  constructor(private workflow: WorkflowService) {}

  private tenantOf(user: AuthUser): string {
    if (!user.tenantId) throw new BadRequestException('No tenant context');
    return user.tenantId;
  }

  // Return a bare array when no pagination is requested (keeps Lab Work tab
  // counts and other array consumers working), or the paginated envelope when
  // page/limit are supplied by a list screen.
  private respond<T>(res: { items: T[]; total: number }, page?: string, limit?: string) {
    if (!limit) return res.items;
    return paginated(res.items, res.total, Number(page) || 1, Number(limit));
  }

  // ---- New Collection (COLLECTOR one-shot, offline-safe) ----
  // Creates patient + visit + payment + sample collection in one idempotent call.
  // ADMIN/MANAGER get it too; the Receptionist uses the "Came for Test" (visit)
  // flow instead.
  @Post('new-collection')
  @Roles(Role.ADMIN, Role.MANAGER, Role.COLLECTOR)
  newCollection(@Body() dto: NewCollectionDto, @CurrentUser() user: AuthUser) {
    return this.workflow.createCollection(this.tenantOf(user), dto, user.sub);
  }

  // ---- Collection (COLLECTOR) ----
  @Get('collection')
  @Roles(Role.ADMIN, Role.MANAGER, Role.COLLECTOR)
  async collectionQueue(@CurrentUser() user: AuthUser, @Query('page') page?: string, @Query('limit') limit?: string) {
    const res = await this.workflow.collectionQueue(this.tenantOf(user), Number(page) || 1, limit ? Number(limit) : undefined);
    return this.respond(res, page, limit);
  }

  // Collection history. A COLLECTOR only ever sees their own collections —
  // scoping is forced here from the JWT, never trusting a client collectorId.
  // ADMIN/MANAGER see all and may pass ?collectorId to filter. ?from/?to = range.
  @Get('collection/history')
  @Roles(Role.ADMIN, Role.MANAGER, Role.COLLECTOR)
  collectionHistory(
    @CurrentUser() user: AuthUser,
    @Query('collectorId') collectorId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const ownCollectorId = user.role === Role.COLLECTOR ? user.sub : null;
    return this.workflow.collectionHistory(this.tenantOf(user), { ownCollectorId, collectorId, from, to });
  }

  @Post('items/:itemId/collect')
  @Roles(Role.ADMIN, Role.COLLECTOR)
  collect(@Param('itemId') itemId: string, @Body() dto: CollectDto, @CurrentUser() user: AuthUser) {
    return this.workflow.collect(this.tenantOf(user), itemId, dto, user.sub);
  }

  // Container-wise consolidated collection checklist for one visit.
  @Get('visits/:invoiceId/collection')
  @Roles(Role.ADMIN, Role.MANAGER, Role.COLLECTOR)
  visitCollection(@Param('invoiceId') invoiceId: string, @CurrentUser() user: AuthUser) {
    return this.workflow.visitCollection(this.tenantOf(user), invoiceId);
  }

  // Collect one physical sample (per-sample, partial collection).
  @Post('samples/:sampleId/collect')
  @Roles(Role.ADMIN, Role.COLLECTOR)
  collectSample(@Param('sampleId') sampleId: string, @Body() dto: CollectSampleDto, @CurrentUser() user: AuthUser) {
    return this.workflow.collectSample(this.tenantOf(user), sampleId, dto, user.sub);
  }

  // Collect a whole consolidated container (several samples sharing one tube).
  @Post('samples/collect-group')
  @Roles(Role.ADMIN, Role.COLLECTOR)
  collectGroup(@Body() dto: CollectGroupDto, @CurrentUser() user: AuthUser) {
    return this.workflow.collectContainerGroup(this.tenantOf(user), dto.sampleIds, dto, user.sub);
  }

  // Reject a collected sample/container → recollection (reason + audit).
  @Post('samples/:sampleId/reject')
  @Roles(Role.ADMIN, Role.COLLECTOR, Role.TECHNICIAN)
  rejectSample(@Param('sampleId') sampleId: string, @Body() dto: RejectSampleDto, @CurrentUser() user: AuthUser) {
    return this.workflow.rejectSample(this.tenantOf(user), sampleId, dto, user.sub);
  }

  // Add ad-hoc samples to a test (at collection time or afterwards — reopens the
  // test to Collection if it had already advanced).
  @Post('items/:itemId/samples')
  @Roles(Role.ADMIN, Role.COLLECTOR, Role.TECHNICIAN)
  addSamples(@Param('itemId') itemId: string, @Body() dto: AddSamplesDto, @CurrentUser() user: AuthUser) {
    return this.workflow.addSamples(this.tenantOf(user), itemId, dto, user.sub);
  }

  // Send a test back to Collection without losing results/samples.
  @Post('items/:itemId/send-back')
  @Roles(Role.ADMIN, Role.MANAGER, Role.TECHNICIAN, Role.PATHOLOGIST)
  sendBack(@Param('itemId') itemId: string, @Body() dto: SendBackDto, @CurrentUser() user: AuthUser) {
    return this.workflow.sendBack(this.tenantOf(user), itemId, dto, user.sub);
  }

  @Post('items/:itemId/receive')
  @Roles(Role.ADMIN, Role.COLLECTOR, Role.TECHNICIAN)
  receive(@Param('itemId') itemId: string, @CurrentUser() user: AuthUser) {
    return this.workflow.receive(this.tenantOf(user), itemId, user.sub);
  }

  // ---- Results (TECHNICIAN) ----
  @Get('worklist')
  @Roles(Role.ADMIN, Role.MANAGER, Role.TECHNICIAN)
  async worklist(@CurrentUser() user: AuthUser, @Query('page') page?: string, @Query('limit') limit?: string) {
    const res = await this.workflow.resultWorklist(this.tenantOf(user), Number(page) || 1, limit ? Number(limit) : undefined);
    return this.respond(res, page, limit);
  }

  @Put('items/:itemId/result')
  @Roles(Role.ADMIN, Role.TECHNICIAN)
  enterResult(@Param('itemId') itemId: string, @Body() dto: EnterResultDto, @CurrentUser() user: AuthUser) {
    return this.workflow.enterResult(this.tenantOf(user), itemId, dto, user.sub);
  }

  // ---- Verification (PATHOLOGIST) ----
  @Get('verify-queue')
  @Roles(Role.ADMIN, Role.MANAGER, Role.PATHOLOGIST)
  async verifyQueue(@CurrentUser() user: AuthUser, @Query('page') page?: string, @Query('limit') limit?: string) {
    const res = await this.workflow.verifyQueue(this.tenantOf(user), Number(page) || 1, limit ? Number(limit) : undefined);
    return this.respond(res, page, limit);
  }

  @Post('items/:itemId/verify')
  @Roles(Role.ADMIN, Role.PATHOLOGIST)
  verify(@Param('itemId') itemId: string, @CurrentUser() user: AuthUser) {
    return this.workflow.verify(this.tenantOf(user), itemId, user.sub);
  }
}
