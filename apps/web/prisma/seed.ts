/**
 * Seed: the 64-dish catalog (always, idempotent) and the first admin (from SEED_ADMIN_EMAIL).
 * Demo customers are created only outside production. No passwords exist in this system:
 * everyone signs in with a one-time code sent to their email.
 */
import { PrismaClient } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const db = new PrismaClient();

type CatalogRow = { sku: string; name: string; desc?: string; cat: string; sens?: string; status?: string; off?: boolean };

async function main() {
  const rows: CatalogRow[] = JSON.parse(readFileSync(join(__dirname, 'data', 'catalog.json'), 'utf8'));
  for (const [i, r] of rows.entries()) {
    const photo = existsSync(join(__dirname, '..', 'public', 'photos', `${r.sku}.jpg`)) ? `/photos/${r.sku}.jpg` : null;
    await db.product.upsert({
      where: { sku: r.sku },
      update: { name: r.name, desc: r.desc || null, category: r.cat || 'ללא קטגוריה', sensitivity: r.sens || 'בינוני', photo },
      create: {
        sku: r.sku,
        name: r.name,
        desc: r.desc || null,
        category: r.cat || 'ללא קטגוריה',
        sensitivity: r.sens || 'בינוני',
        photo,
        sort: i,
        // owner 2026-12-09: dishes missing from Yochananof's list start hidden; the catalog toggle decides after that
        active: !r.off,
      },
    });
  }
  console.log(`catalog: ${rows.length} dishes`);

  // Yochananof item codes (owner's list). Only fills empty codes, so an edit made in the admin is never overwritten.
  const yc: { codes: Record<string, string> } = JSON.parse(readFileSync(join(__dirname, 'data', 'yochananof-codes.json'), 'utf8'));
  for (const [sku, code] of Object.entries(yc.codes)) {
    await db.product.updateMany({ where: { sku, yochananofCode: null }, data: { yochananofCode: code } });
  }

  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  if (adminEmail) {
    await db.user.upsert({
      where: { email: adminEmail },
      update: { role: 'ADMIN', active: true },
      create: { email: adminEmail, name: process.env.SEED_ADMIN_NAME || 'מנהל/ת', role: 'ADMIN' },
    });
    console.log('admin ready');
    // the first admin activates through a one-time link printed only to the server's deploy log (visible to the account owner)
    const admin = await db.user.findUniqueOrThrow({ where: { email: adminEmail } });
    // a new link only when there is none still valid, so restarts do not invalidate one already sent
    if (!admin.passwordHash && !(admin.inviteExpires && admin.inviteExpires > new Date())) {
      const token = randomBytes(32).toString('base64url');
      await db.user.update({
        where: { id: admin.id },
        data: { inviteHash: createHash('sha256').update(token).digest('hex'), inviteExpires: new Date(Date.now() + 7 * 24 * 3600_000) },
      });
      const base = (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:3000').replace(/\/$/, '');
      const link = `${base}/activate?t=${token}`;
      console.log(`ADMIN ACTIVATION LINK (7 days, one use): ${link}`);
      if (process.env.RESEND_API_KEY && process.env.MAIL_FROM) {
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: process.env.MAIL_FROM, to: [adminEmail], subject: 'הפעלת חשבון המנהל בסבתא מסעודי', text: `לבחירת סיסמה:\n\n${link}\n\nהקישור תקף ל־7 ימים ולשימוש אחד.` }),
        }).catch(() => null);
        console.log(r?.ok ? 'admin activation email sent' : 'admin activation email NOT sent (use the link above)');
      }
    }
  }

  if (process.env.NODE_ENV !== 'production' && process.env.SEED_DEMO === '1') {
    const c = await db.customer.upsert({
      where: { id: 'demo-customer' },
      update: {},
      create: { id: 'demo-customer', name: 'לקוח לדוגמה בע״מ' },
    });
    await db.site.upsert({
      where: { id: 'demo-site' },
      update: {},
      create: { id: 'demo-site', customerId: c.id, name: 'סניף ראשי', address: 'רחוב הדוגמה 1', city: 'תל אביב' },
    });
    await db.user.upsert({
      where: { email: 'customer@example.test' },
      update: {},
      create: { email: 'customer@example.test', name: 'לקוח לדוגמה', phone: '050-0000000', customerId: c.id },
    });
    await db.user.upsert({
      where: { email: 'admin@example.test' },
      update: {},
      create: { email: 'admin@example.test', name: 'מנהל לדוגמה', role: 'ADMIN' },
    });
    console.log('demo data ready (dev only)');
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
