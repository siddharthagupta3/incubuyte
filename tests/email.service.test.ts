import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  BrevoEmailService,
  FakeEmailService,
} from '../src/services/email.service.js';

describe('EmailService implementations', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('FakeEmailService records sent emails in memory without network calls', async () => {
    const emailService = new FakeEmailService();

    await emailService.sendEmail({
      to: 'alice@example.com',
      subject: 'Your OTP Code',
      htmlContent: '<p>Code: 123456</p>',
      textContent: 'Code: 123456',
    });

    expect(emailService.sentEmails).toHaveLength(1);
    expect(emailService.sentEmails[0]).toMatchObject({
      to: 'alice@example.com',
      subject: 'Your OTP Code',
    });

    emailService.clear();
    expect(emailService.sentEmails).toHaveLength(0);
  });

  it('BrevoEmailService sends a POST request to Brevo SMTP endpoint with api-key header', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      text: async () => '{"messageId":"<msg-1>"}',
    });
    vi.stubGlobal('fetch', mockFetch);

    const brevo = new BrevoEmailService({
      apiKey: 'xkeysib-test-secret',
      senderEmail: 'noreply@incubyte.dev',
      senderName: 'IncubyteTickets',
    });

    await brevo.sendEmail({
      to: 'alice@example.com',
      subject: 'Verify your email',
      htmlContent: '<p>Your code is 654321</p>',
      textContent: 'Your code is 654321',
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      'Content-Type': 'application/json',
      'api-key': 'xkeysib-test-secret',
    });

    const body = JSON.parse(init.body as string);
    expect(body).toEqual({
      sender: { email: 'noreply@incubyte.dev', name: 'IncubyteTickets' },
      to: [{ email: 'alice@example.com' }],
      subject: 'Verify your email',
      htmlContent: '<p>Your code is 654321</p>',
      textContent: 'Your code is 654321',
    });
  });

  it('BrevoEmailService throws on non-OK HTTP responses without leaking the API key', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => 'Unauthorized',
    });
    vi.stubGlobal('fetch', mockFetch);

    const brevo = new BrevoEmailService({
      apiKey: 'xkeysib-super-secret',
      senderEmail: 'noreply@incubyte.dev',
      senderName: 'IncubyteTickets',
    });

    await expect(
      brevo.sendEmail({
        to: 'alice@example.com',
        subject: 'Test',
        htmlContent: '<p>Test</p>',
      })
    ).rejects.toThrow(/401|brevo/i);

    try {
      await brevo.sendEmail({
        to: 'alice@example.com',
        subject: 'Test',
        htmlContent: '<p>Test</p>',
      });
    } catch (err) {
      expect((err as Error).message).not.toContain('xkeysib-super-secret');
    }
  });

  it('BrevoEmailService throws when apiKey or senderEmail is missing', async () => {
    const brevo = new BrevoEmailService({
      apiKey: '',
      senderEmail: '',
      senderName: 'IncubyteTickets',
    });

    await expect(
      brevo.sendEmail({
        to: 'alice@example.com',
        subject: 'Test',
        htmlContent: '<p>Test</p>',
      })
    ).rejects.toThrow(/brevo/i);
  });
});
