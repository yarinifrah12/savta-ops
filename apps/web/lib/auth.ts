import 'server-only';
import { createHash, createHmac, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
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
const IDLE_MS = { CUSTOMER: 12 * 3600_000, STAFF: 60 * 60_000, ADMIN: 60 * 60_000, CHECKER: 60 * 60_000, DRIVER: 12 * 3600_000 } as const;
const LIFETIME_MS = { CUSTOMER: 30 * 24 * 3600_000, STAFF: 12 * 3600_000, ADMIN: 12 * 3600_000, CHECKER: 12 * 3600_000, DRIVER: 7 * 24 * 3600_000 } as const;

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
  await startSession(user);
  return { ok: true, role: user.role };
}

async function startSession(user: User) {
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
}

/* ---------- Password sign-in ----------
 * Passwords are chosen by the user through a one-time activation link (7 days), never set or seen by an admin.
 * Stored as scrypt with a 16-byte salt. 5 wrong tries lock the account for 15 minutes.
 * Unknown emails get the same answer and the same work, so the form cannot reveal who is registered. */
const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const INVITE_MS = 7 * 24 * 3600_000;
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60_000;
export const PASSWORD_MIN = 10;

async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('base64')}$${(await scrypt(pw, salt, 64)).toString('base64')}`;
}
async function checkPassword(pw: string, stored: string | null): Promise<boolean> {
  const [kind, salt, hash] = (stored || 'none$AAAAAAAAAAAAAAAAAAAAAA==$').split('$');
  const got = await scrypt(pw, Buffer.from(salt, 'base64'), 64);
  const want = Buffer.from(hash || '', 'base64');
  return kind === 'scrypt' && want.length === got.length && timingSafeEqual(got, want);
}

export async function passwordLogin(rawEmail: string, pw: string): Promise<{ ok: boolean; error?: string; role?: Role }> {
  const bad = { ok: false, error: 'המייל או הסיסמה שגויים.' };
  const email = normEmail(rawEmail);
  if (!EMAIL_RE.test(email) || pw.length === 0 || pw.length > 200) return bad;
  const user = await db.user.findUnique({ where: { email } });
  if (user?.lockedUntil && user.lockedUntil > new Date()) {
    await checkPassword(pw, null);
    return { ok: false, error: 'יותר מדי ניסיונות. אפשר לנסות שוב בעוד רבע שעה.' };
  }
  const ok = await checkPassword(pw, user?.passwordHash ?? null);
  if (!user || !user.active || !user.passwordHash || !ok) {
    if (user) {
      const fails = user.failedLogins + 1;
      await db.user.update({
        where: { id: user.id },
        data: fails >= MAX_FAILS ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } : { failedLogins: fails },
      });
      await audit('login.fail', user.id);
    }
    return bad;
  }
  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  await startSession(user);
  return { ok: true, role: user.role };
}

/**
 * Activation link token for a user. The token is derived from the user and the link's expiry, so pressing
 * "send again" while a link is still valid gives the SAME link: the customer is never confused by several
 * links (owner, 2026-12-28). A new link is made only after activation or expiry.
 */
const inviteToken = (userId: string, exp: Date) =>
  createHmac('sha256', authSecret()).update(`invite:${userId}:${exp.getTime()}`).digest('base64url');

export async function issueInvite(userId: string): Promise<string> {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (u.inviteHash && u.inviteExpires && u.inviteExpires.getTime() > Date.now() + 24 * 3600 * 1000) {
    const same = inviteToken(u.id, u.inviteExpires);
    if (sha(same) === u.inviteHash) return same;
  }
  const exp = new Date(Date.now() + INVITE_MS);
  const token = inviteToken(userId, exp);
  await db.user.update({ where: { id: userId }, data: { inviteHash: sha(token), inviteExpires: exp } });
  return token;
}

export async function inviteUser(token: string) {
  if (!/^[\w-]{43}$/.test(token)) return null;
  const u = await db.user.findUnique({ where: { inviteHash: sha(token) } });
  return u && u.active && u.inviteExpires && u.inviteExpires > new Date() ? u : null;
}

export async function activate(token: string, pw: string): Promise<{ ok: boolean; error?: string; role?: Role }> {
  const u = await inviteUser(token);
  if (!u) return { ok: false, error: 'הקישור לא תקף או שפג תוקפו. צריך לבקש קישור חדש מהמנהל.' };
  if (pw.length < PASSWORD_MIN || pw.length > 200) return { ok: false, error: `הסיסמה צריכה להיות באורך ${PASSWORD_MIN} תווים לפחות.` };
  const r = await db.user.updateMany({
    where: { id: u.id, inviteHash: u.inviteHash },
    data: { passwordHash: await hashPassword(pw), inviteHash: null, inviteExpires: null, failedLogins: 0, lockedUntil: null },
  });
  if (!r.count) return { ok: false, error: 'הקישור כבר נוצל.' };
  await db.session.deleteMany({ where: { userId: u.id } });
  await audit('password.set', u.id);
  await startSession(u);
  return { ok: true, role: u.role };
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
  if (u.role === 'CUSTOMER' || u.role === 'CHECKER' || u.role === 'DRIVER' || (adminOnly && u.role !== 'ADMIN')) redirect(homeOf(u.role));
  return u;
}

/** The exit-check screen: checkers, staff and admins. */
export async function requireChecker(): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect('/login');
  if (u.role === 'CUSTOMER') redirect('/');
  if (u.role === 'DRIVER') redirect('/driver');
  return u;
}

/** Drivers (and staff/admins) may use the driver screen. */
export async function requireDriver(): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect('/login');
  if (u.role === 'CUSTOMER' || u.role === 'CHECKER') redirect(homeOf(u.role));
  return u;
}

export const homeOf = (role: Role) => (role === 'CUSTOMER' ? '/' : role === 'CHECKER' ? '/factory/cpet' : role === 'DRIVER' ? '/driver' : '/admin/dashboard');

/** The public address of this app, for activation links. */
export async function baseUrl(): Promise<string> {
  const env = process.env.APP_URL || process.env.RENDER_EXTERNAL_URL;
  if (env) return env.replace(/\/$/, '');
  const h = await headers();
  return `${h.get('x-forwarded-proto') || 'http'}://${h.get('host')}`;
}

/**
 * Creates a fresh activation link and emails it to the user. The link is also returned, so the admin can
 * copy it or send it by WhatsApp when mail is not set up or the message did not arrive.
 */
export async function sendInvite(userId: string, reset = false): Promise<{ link: string; mailed: boolean }> {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const link = `${await baseUrl()}/activate?t=${await issueInvite(u.id)}`;
  const subject = reset ? 'איפוס סיסמה לסבתא מסעודי' : 'הוזמנת להזמין מסבתא מסעודי';
  const text = [
    `שלום ${u.name},`,
    reset ? 'לבחירת סיסמה חדשה:' : 'נפתח לך חשבון להזמנות בסבתא מסעודי. שם המשתמש שלך הוא כתובת המייל הזו. לבחירת סיסמה:',
    link,
    'הקישור תקף ל־7 ימים ולשימוש אחד. אם לא ציפית להודעה הזו, אפשר להתעלם ממנה.',
  ].join('\n\n');
  try {
    await sendMail(u.email, subject, text);
    return { link, mailed: true };
  } catch {
    return { link, mailed: false };
  }
}
