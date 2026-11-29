import 'server-only';
import { appendFileSync } from 'node:fs';
import { isProd, mailConfig } from './env';

/**
 * Sends a sign-in code. Production uses the Resend API with a key from the server environment.
 * Outside production, without a key, the message goes to a local file (.dev-outbox) instead, so
 * development never needs a real mailbox. Production without a key refuses: no fake codes in production.
 */
export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  const { resendKey, from } = mailConfig();
  if (!resendKey || !from) {
    if (isProd) throw new Error('Mail is not configured');
    appendFileSync('.dev-outbox', `${new Date().toISOString()}\t${to}\t${subject}\t${text.replace(/\n/g, ' ')}\n`);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });
  if (!res.ok) throw new Error(`Mail provider error ${res.status}`);
}
