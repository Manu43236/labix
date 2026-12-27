import { Module } from '@nestjs/common';
import { InvoicesModule } from '../invoices/invoices.module';
import { ContainersModule } from '../containers/containers.module';
import { RangesModule } from '../ranges/ranges.module';
import { WorkflowService } from './workflow.service';
import { ReportsService } from './reports.service';
import { WorkflowController } from './workflow.controller';
import { ReportsController } from './reports.controller';

@Module({
  imports: [InvoicesModule, ContainersModule, RangesModule],
  providers: [WorkflowService, ReportsService],
  controllers: [WorkflowController, ReportsController],
})
export class ReportsModule {}
