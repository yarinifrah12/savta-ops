import 'server-only';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Role, User } from '@prisma/client';
import { db } from './db';
import { authSecret, isProd } from './env';
import { sendMail } from './mail';

/**
 * Passwordless sign-in: a 6-digit one-time code sent to the user's email.
 * - Codes are stored only as an HMAC, expire after 10 minutes, and allow 5 tries.
 * - At most 5 codes per email per hour and 20 per IP per hour.
 * - The response never says whether an email is registered.
 * - Sessions: a random token in an httpOnly cookie, stored hashed; idle timeout and absolute lifetime.
 */
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_TRIES = 5;
const COOKIE = isProd ? '__Host-sm_session' : 'sm_session';
const IDLE_MS = { CUSTOMER: 12 * 3600_000, STAFF: 60 * 60_000, ADMIN: 60 * 60_000, CHECKER: 60 * 60_000 } as const;
const LIFETIME_MS = { CUSTOMER: 30 * 24 * 3600_000, STAFF: 12 * 3600_000, ADMIN: 12 * 3600_000, CHECKER: 12 * 3600_000 } as const;

const hmac = (v: string) => createHmac('sha256', authSecret()).update(v).digest('hex');
const sha = (v: string) => createHash('sha256').update(v).digest('hex');

export const normEmail = (e: string) => e.trim().toLowerCase();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get('x-forwarded-for') || '').split(',')[0].trim() || h.get('x-real-ip') || 'unknown';
}

export async function audit(action: string, actorId: string | null, target?: string, detail?: string) {
  await db.auditLog.create({ data: { action, actorId, target, detail, ip: await clientIp() } });
}

/** Always resolves the same way for unknown emails, so the form cannot be used to discover customers. */
export async function requestCode(rawEmail: string): Promise<{ ok: boolean; error?: string }> {
  const email = normEmail(rawEmail);
  if (!EMAIL_RE.test(email) || email.length > 200) return { ok: false, error: 'כתובת המייל לא תקינה' };
  const ip = await clientIp();
  const hourAgo = new Date(Date.now() - 3600_000);
  const [perEmail, perIp] = await Promise.all([
    db.loginCode.count({ where: { email, createdAt: { gt: hourAgo } } }),
    db.loginCode.count({ where: { ip, createdAt: { gt: hourAgo } } }),
  ]);
  if (perEmail >= 5 || perIp >= 20) return { ok: false, error: 'נשלחו יותר מדי קודים. אפשר לנסות שוב בעוד שעה.' };

  const user = await db.user.findUnique({ where: { email } });
  // record the attempt either way, so rate limits also cover unknown emails
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await db.loginCode.create({
    data: { email, codeHash: hmac(`${email}:${code}`), expiresAt: new Date(Date.now() + CODE_TTL_MS), ip },
  });
  if (user?.active) {
    await sendMail(
      email,
      'קוד כניסה לסבתא מסעודי',
      `קוד הכניסה שלך: ${code}\nהקוד תקף ל־10 דקות. אם לא ביקשת קוד, אפשר להתעלם מההודעה.`,
    );
  }
  return { ok: true };
}

export async function verifyCode(rawEmail: string, rawCode: string): Promise<{ ok: boolean; error?: string; role?: Role }> {
  const email = normEmail(rawEmail);
  const code = rawCode.replace(/\D/g, '');
  const bad = { ok: false, error: 'הקוד שגוי או שפג תוקפו. אפשר לבקש קוד חדש.' };
  if (code.length !== 6) return bad;
  const rec = await db.loginCode.findFirst({
    where: { email, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });
  if (!rec || rec.attempts >= MAX_TRIES) return bad;
  await db.loginCode.update({ where: { id: rec.id }, data: { attempts: { increment: 1 } } });
  const a = Buffer.from(rec.codeHash, 'hex');
  const b = Buffer.from(hmac(`${email}:${code}`), 'hex');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return bad;
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.active) return bad;
  await db.loginCode.update({ where: { id: rec.id }, data: { usedAt: new Date() } });

  const token = randomBytes(32).toString('base64url');
  await db.session.create({
    data: { tokenHash: sha(token), userId: user.id, expiresAt: new Date(Date.now() + LIFETIME_MS[user.role]) },
  });
  await db.user.update({ where: { id: user.id }, data: { lastLogin: new Date() } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: Math.floor(LIFETIME_MS[user.role] / 1000),
  });
  await audit('login', user.id);
  return { ok: true, role: user.role };
}

export type SessionUser = User & { customer: { id: string; name: string } | null };

export async function currentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({
    where: { tokenHash: sha(token) },
    include: { user: { include: { customer: { select: { id: true, name: true } } } } },
  });
  if (!s) return null;
  const now = Date.now();
  if (s.expiresAt.getTime() < now || now - s.lastSeen.getTime() > IDLE_MS[s.user.role] || !s.user.active) {
    await db.session.delete({ where: { id: s.id } }).catch(() => {});
    return null;
  }
  if (now - s.lastSeen.getTime() > 60_000) {
    await db.session.update({ where: { id: s.id }, data: { lastSeen: new Date() } });
  }
  return s.user;
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha(token) } });
  jar.delete(COOKIE);
}

/** Page guards. A customer user must belong to an active customer. */
export async function requireCustomer(): Promise<SessionUser & { customerId: string }> {
  const u = await currentUser();
  if (!u) redirect('/login');
  if (u.role !== 'CUSTOMER') redirect(homeOf(u.role));
  if (!u.customerId) redirect('/login?e=nocustomer');
  return u as SessionUser & { customerId: string };
}

export async function requireStaff(adminOnly = false): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect('/login');
  if (u.role === 'CUSTOMER' || u.role === 'CHECKER' || (adminOnly && u.role !== 'ADMIN')) redirect(homeOf(u.role));
  return u;
}

/** The exit-check screen: checkers, staff and admins. */
export async function requireChecker(): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect('/login');
  if (u.role === 'CUSTOMER') redirect('/');
  return u;
}

export const homeOf = (role: Role) => (role === 'CUSTOMER' ? '/' : role === 'CHECKER' ? '/check' : '/admin');
