import { Module } from '@nestjs/common';
import { InvoicesModule } from '../invoices/invoices.module';
import { ContainersModule } from '../containers/containers.module';
import { RangesModule } from '../ranges/ranges.module';
import { PatientsModule } from '../patients/patients.module';
import { WorkflowService } from './workflow.service';
import { ReportsService } from './reports.service';
import { WorkflowController } from './workflow.controller';
import { ReportsController } from './reports.controller';

@Module({
  imports: [InvoicesModule, ContainersModule, RangesModule, PatientsModule],
  providers: [WorkflowService, ReportsService],
  controllers: [WorkflowController, ReportsController],
})
export class ReportsModule {}
