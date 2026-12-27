import 'server-only';
import { appendFileSync } from 'node:fs';
import { isProd, mailConfig } from './env';

/**
 * Sends a sign-in code. Production uses the Resend API with a key from the server environment.
 * Outside production, without a key, the message goes to a local file (.dev-outbox) instead, so
 * development never needs a real mailbox. Production without a key refuses: no fake codes in production.
 */
// Mail goes out from a send-only address (noreply); replies are not read (owner, 2026-12-27).
const NO_REPLY_FOOTER = '\n\n—\nזהו מייל אוטומטי, אין להשיב אליו. את ההזמנות מנהלים באתר.';

export async function sendMail(to: string, subject: string, body: string): Promise<void> {
  const text = body + NO_REPLY_FOOTER;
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
