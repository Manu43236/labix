import { BadRequestException, Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user';
import { Roles } from '../common/roles.decorator';
import { AddSamplesDto, CollectDto, CollectSampleDto, EnterResultDto } from './dto';
import { WorkflowService } from './workflow.service';

@Controller('workflow')
export class WorkflowController {
  constructor(private workflow: WorkflowService) {}

  private tenantOf(user: AuthUser): string {
    if (!user.tenantId) throw new BadRequestException('No tenant context');
    return user.tenantId;
  }

  // ---- Collection (COLLECTOR) ----
  @Get('collection')
  @Roles(Role.ADMIN, Role.MANAGER, Role.COLLECTOR)
  collectionQueue(@CurrentUser() user: AuthUser) {
    return this.workflow.collectionQueue(this.tenantOf(user));
  }

  @Post('items/:itemId/collect')
  @Roles(Role.ADMIN, Role.COLLECTOR)
  collect(@Param('itemId') itemId: string, @Body() dto: CollectDto, @CurrentUser() user: AuthUser) {
    return this.workflow.collect(this.tenantOf(user), itemId, dto, user.sub);
  }

  // Collect one physical sample (per-sample, partial collection).
  @Post('samples/:sampleId/collect')
  @Roles(Role.ADMIN, Role.COLLECTOR)
  collectSample(@Param('sampleId') sampleId: string, @Body() dto: CollectSampleDto, @CurrentUser() user: AuthUser) {
    return this.workflow.collectSample(this.tenantOf(user), sampleId, dto, user.sub);
  }

  // Add ad-hoc samples to a test at collection time (beyond its predefined set).
  @Post('items/:itemId/samples')
  @Roles(Role.ADMIN, Role.COLLECTOR)
  addSamples(@Param('itemId') itemId: string, @Body() dto: AddSamplesDto, @CurrentUser() user: AuthUser) {
    return this.workflow.addSamples(this.tenantOf(user), itemId, dto, user.sub);
  }

  @Post('items/:itemId/receive')
  @Roles(Role.ADMIN, Role.COLLECTOR, Role.TECHNICIAN)
  receive(@Param('itemId') itemId: string, @CurrentUser() user: AuthUser) {
    return this.workflow.receive(this.tenantOf(user), itemId, user.sub);
  }

  // ---- Results (TECHNICIAN) ----
  @Get('worklist')
  @Roles(Role.ADMIN, Role.MANAGER, Role.TECHNICIAN)
  worklist(@CurrentUser() user: AuthUser) {
    return this.workflow.resultWorklist(this.tenantOf(user));
  }

  @Put('items/:itemId/result')
  @Roles(Role.ADMIN, Role.TECHNICIAN)
  enterResult(@Param('itemId') itemId: string, @Body() dto: EnterResultDto, @CurrentUser() user: AuthUser) {
    return this.workflow.enterResult(this.tenantOf(user), itemId, dto, user.sub);
  }

  // ---- Verification (PATHOLOGIST) ----
  @Get('verify-queue')
  @Roles(Role.ADMIN, Role.MANAGER, Role.PATHOLOGIST)
  verifyQueue(@CurrentUser() user: AuthUser) {
    return this.workflow.verifyQueue(this.tenantOf(user));
  }

  @Post('items/:itemId/verify')
  @Roles(Role.ADMIN, Role.PATHOLOGIST)
  verify(@Param('itemId') itemId: string, @CurrentUser() user: AuthUser) {
    return this.workflow.verify(this.tenantOf(user), itemId, user.sub);
  }
}
