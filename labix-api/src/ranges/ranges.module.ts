import { Module } from '@nestjs/common';
import { RangesService } from './ranges.service';
import { RangesController } from './ranges.controller';

@Module({
  providers: [RangesService],
  controllers: [RangesController],
  exports: [RangesService], // result entry / verification / reports flag against ranges
})
export class RangesModule {}
