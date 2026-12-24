import { Module } from '@nestjs/common';
import { WorkflowService } from './workflow.service';
import { ReportsService } from './reports.service';
import { WorkflowController } from './workflow.controller';
import { ReportsController } from './reports.controller';

@Module({
  providers: [WorkflowService, ReportsService],
  controllers: [WorkflowController, ReportsController],
})
export class ReportsModule {}
