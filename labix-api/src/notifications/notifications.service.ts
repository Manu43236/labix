import { Injectable, Logger } from '@nestjs/common';

// ponytail: WhatsApp is a placeholder only — NOT implemented yet.
// When a provider (e.g. WhatsApp Cloud API / Gupshup) is chosen, wire it here.
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('Notifications');

  // Shared household numbers: the link goes to the number on file, but the
  // message names the specific patient so the family knows whose report it is.
  async sendReportLink(
    mobile: string,
    link: string,
    patientName?: string,
  ): Promise<{ queued: boolean; placeholder: true }> {
    const what = patientName ? `report for ${patientName}` : 'report link';
    this.logger.log(`[PLACEHOLDER] would WhatsApp ${what} to ${mobile}: ${link}`);
    return { queued: false, placeholder: true };
  }
}
