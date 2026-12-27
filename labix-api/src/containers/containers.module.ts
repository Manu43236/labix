import { Module } from '@nestjs/common';
import { ContainersService } from './containers.service';
import { ContainersController } from './containers.controller';

@Module({
  providers: [ContainersService],
  controllers: [ContainersController],
  exports: [ContainersService], // WorkflowService stamps containers on samples
})
export class ContainersModule {}
