import { Global, Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';

// Placeholder module. WhatsApp sending is intentionally not implemented yet.
@Global()
@Module({
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
