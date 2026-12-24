import { Module } from '@nestjs/common';
import { MasterTestsService } from './master-tests.service';
import { MasterTestsController } from './master-tests.controller';

@Module({
  providers: [MasterTestsService],
  controllers: [MasterTestsController],
  exports: [MasterTestsService],
})
export class MasterTestsModule {}
