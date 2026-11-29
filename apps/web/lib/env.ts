import 'server-only';

/** Server-only settings. Every secret comes from the server environment and never reaches the browser. */
function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing server setting ${name}`);
  return v;
}

export const isProd = process.env.NODE_ENV === 'production';

export function authSecret(): string {
  const s = need('AUTH_SECRET');
  if (isProd && (s.length < 32 || s.startsWith('dev-'))) throw new Error('AUTH_SECRET is too weak for production');
  return s;
}

export const mailConfig = () => ({
  resendKey: process.env.RESEND_API_KEY || '',
  from: process.env.MAIL_FROM || '',
});
