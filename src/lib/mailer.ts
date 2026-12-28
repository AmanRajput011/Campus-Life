import nodemailer from 'nodemailer';

export interface EmailSendResult {
  delivered: boolean;
  provider?: 'resend' | 'sendgrid' | 'smtp';
  skipped?: boolean;
  error?: string;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function isEmailDeliveryConfigured(): boolean {
  const hasResend = Boolean(process.env['RESEND_API_KEY']?.trim());
  const hasSendGrid = Boolean(process.env['SENDGRID_API_KEY']?.trim());
  const hasSmtp = Boolean(
    process.env['SMTP_HOST']?.trim() &&
      process.env['SMTP_USER']?.trim() &&
      process.env['SMTP_PASS']?.trim(),
  );
  return hasResend || hasSendGrid || hasSmtp;
}

function getFromAddress(): string {
  return (
    process.env['EMAIL_FROM']?.trim() ||
    process.env['SMTP_FROM']?.trim() ||
    'Campus Life <no-reply@campuslife.app>'
  );
}

export function resolvePublicAppUrl(reqOrigin?: string | null): string {
  const configured = process.env['APP_URL']?.trim();
  if (configured && /^https?:\/\//i.test(configured) && !configured.includes('MY_APP_URL')) {
    return configured.replace(/\/+$/, '');
  }
  if (reqOrigin && /^https?:\/\//i.test(reqOrigin)) {
    return reqOrigin.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailSendResult> {
  const from = getFromAddress();
  const resendKey = process.env['RESEND_API_KEY']?.trim();
  const sendgridKey = process.env['SENDGRID_API_KEY']?.trim();
  const smtpHost = process.env['SMTP_HOST']?.trim();
  const smtpUser = process.env['SMTP_USER']?.trim();
  const smtpPass = process.env['SMTP_PASS']?.trim();

  if (resendKey) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [params.to],
          subject: params.subject,
          text: params.text,
          html: params.html,
        }),
      });
      if (!response.ok) {
        console.error('Resend email failed:', response.status);
        return { delivered: false, provider: 'resend', error: `HTTP ${response.status}` };
      }
      return { delivered: true, provider: 'resend' };
    } catch (err) {
      console.error('Resend email error:', err instanceof Error ? err.message : 'network error');
      return { delivered: false, provider: 'resend', error: 'Network error' };
    }
  }

  if (sendgridKey) {
    try {
      const fromMatch = from.match(/<([^>]+)>/);
      const fromEmail = fromMatch?.[1] || from;
      const fromName = fromMatch ? from.replace(/<[^>]+>/, '').trim() : 'Campus Life';
      const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sendgridKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: params.to }] }],
          from: { email: fromEmail, name: fromName || 'Campus Life' },
          subject: params.subject,
          content: [
            { type: 'text/plain', value: params.text },
            { type: 'text/html', value: params.html },
          ],
        }),
      });
      if (!response.ok) {
        console.error('SendGrid email failed:', response.status);
        return { delivered: false, provider: 'sendgrid', error: `HTTP ${response.status}` };
      }
      return { delivered: true, provider: 'sendgrid' };
    } catch (err) {
      console.error('SendGrid email error:', err instanceof Error ? err.message : 'network error');
      return { delivered: false, provider: 'sendgrid', error: 'Network error' };
    }
  }

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const port = Number(process.env['SMTP_PORT'] || 587);
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number.isFinite(port) ? port : 587,
        secure: port === 465,
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail({
        from,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
      });
      return { delivered: true, provider: 'smtp' };
    } catch (err) {
      console.error('SMTP email error:', err instanceof Error ? err.message : 'send error');
      return { delivered: false, provider: 'smtp', error: 'SMTP send error' };
    }
  }

  return { delivered: false, skipped: true };
}

function buildCampusEmailShell(params: {
  heading: string;
  bodyText: string;
  ctaLabel: string;
  ctaUrl: string;
  footnote: string;
}): { text: string; html: string } {
  const safeHeading = escapeHtml(params.heading);
  const safeBody = escapeHtml(params.bodyText);
  const safeLabel = escapeHtml(params.ctaLabel);
  const safeUrl = escapeHtml(params.ctaUrl);
  const safeFootnote = escapeHtml(params.footnote);

  const text = `${params.heading}\n\n${params.bodyText}\n\n${params.ctaLabel}: ${params.ctaUrl}\n\n${params.footnote}\n— Campus Life`;
  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#F8FAFF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#102A66;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #DCE5F5;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="background:#102A66;padding:20px 24px;color:#FFFFFF;font-size:18px;font-weight:700;">
          Campus Life
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <h1 style="margin:0 0 12px;font-size:20px;color:#102A66;">${safeHeading}</h1>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334E7B;">${safeBody}</p>
          <p style="margin:0 0 24px;">
            <a href="${safeUrl}" style="display:inline-block;background:#1454E8;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:700;padding:12px 22px;border-radius:999px;">${safeLabel}</a>
          </p>
          <p style="margin:0;font-size:12px;line-height:1.5;color:#64748B;">${safeFootnote}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { text, html };
}

export async function sendPasswordResetEmail(params: {
  to: string;
  resetUrl: string;
}): Promise<EmailSendResult> {
  const { text, html } = buildCampusEmailShell({
    heading: 'Reset your Campus Life password',
    bodyText:
      'We received a request to reset the password for your Campus Life account. Click the button below to choose a new password.',
    ctaLabel: 'Reset Password',
    ctaUrl: params.resetUrl,
    footnote:
      'This link expires in 30 minutes and can only be used once. If you did not request this, you can safely ignore this email.',
  });
  return sendTransactionalEmail({
    to: params.to,
    subject: 'Reset your Campus Life password',
    text,
    html,
  });
}

export async function sendVerificationEmail(params: {
  to: string;
  verifyUrl: string;
}): Promise<EmailSendResult> {
  const { text, html } = buildCampusEmailShell({
    heading: 'Verify your email address',
    bodyText:
      'Welcome to Campus Life! Please confirm your email address so your academic account stays protected and verified.',
    ctaLabel: 'Verify Email',
    ctaUrl: params.verifyUrl,
    footnote:
      'This verification link expires in 24 hours. If you did not create a Campus Life account, you can safely ignore this message.',
  });
  return sendTransactionalEmail({
    to: params.to,
    subject: 'Verify your Campus Life email address',
    text,
    html,
  });
}
