import { Injectable, Logger } from '@nestjs/common';

// ponytail: WhatsApp is a placeholder only — NOT implemented yet.
// When a provider (e.g. WhatsApp Cloud API / Gupshup) is chosen, wire it here.
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('Notifications');

  async sendReportLink(mobile: string, link: string): Promise<{ queued: boolean; placeholder: true }> {
    this.logger.log(`[PLACEHOLDER] would WhatsApp report link to ${mobile}: ${link}`);
    return { queued: false, placeholder: true };
  }
}
