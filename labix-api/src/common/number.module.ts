import { Global, Module } from '@nestjs/common';
import { NumberService } from './number.service';

// Global so every feature can inject NumberService without wiring imports,
// matching PrismaModule/AuditModule.
@Global()
@Module({
  providers: [NumberService],
  exports: [NumberService],
})
export class NumberModule {}
