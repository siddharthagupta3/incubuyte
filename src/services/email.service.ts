export interface EmailMessage {
  to: string;
  subject: string;
  htmlContent: string;
  textContent?: string;
}

export interface EmailService {
  sendEmail(message: EmailMessage): Promise<void>;
}

/**
 * In-memory EmailService used in tests so no real emails are ever sent.
 */
export class FakeEmailService implements EmailService {
  readonly sentEmails: EmailMessage[] = [];

  async sendEmail(message: EmailMessage): Promise<void> {
    this.sentEmails.push(message);
  }

  clear(): void {
    this.sentEmails.length = 0;
  }
}

export interface BrevoConfig {
  apiKey: string;
  senderEmail: string;
  senderName: string;
}

/**
 * Brevo transactional email implementation using built-in fetch against v3 SMTP API.
 */
export class BrevoEmailService implements EmailService {
  private readonly apiKey: string;
  private readonly senderEmail: string;
  private readonly senderName: string;

  constructor(config?: Partial<BrevoConfig>) {
    this.apiKey = config?.apiKey ?? process.env.BREVO_API_KEY ?? '';
    this.senderEmail =
      config?.senderEmail ?? process.env.BREVO_SENDER_EMAIL ?? '';
    this.senderName =
      config?.senderName ?? process.env.BREVO_SENDER_NAME ?? 'IncubyteTickets';
  }

  async sendEmail(message: EmailMessage): Promise<void> {
    if (!this.apiKey || !this.senderEmail) {
      throw new Error(
        'Brevo email configuration missing (BREVO_API_KEY and BREVO_SENDER_EMAIL are required)'
      );
    }

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': this.apiKey,
      },
      body: JSON.stringify({
        sender: {
          email: this.senderEmail,
          name: this.senderName,
        },
        to: [{ email: message.to }],
        subject: message.subject,
        htmlContent: message.htmlContent,
        textContent: message.textContent,
      }),
    });

    if (!response.ok) {
      throw new Error(`Brevo email request failed with status ${response.status}`);
    }
  }
}
