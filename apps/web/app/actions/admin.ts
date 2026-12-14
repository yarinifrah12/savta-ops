'use server';
import { revalidatePath } from 'next/cache';
import { notifyOrder } from '@/lib/notify';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { audit, normEmail, requireStaff, sendInvite } from '@/lib/auth';
import { db } from '@/lib/db';
import { isOpen, nextStatus, STATUS_HE } from '@/lib/orders';

const id = z.string().min(1).max(40);
const back = (form: FormData, fallback: string) => {
  const to = String(form.get('back') || fallback);
  return to.startsWith('/admin') ? to : fallback;
};

/** Moves an order one step along the flow, rejects it, or approves/declines a cancellation request. */
export async function orderAction(form: FormData) {
  const u = await requireStaff();
  const orderId = id.parse(form.get('orderId'));
  const act = z.enum(['advance', 'reject', 'cancel_ok', 'cancel_no']).parse(form.get('act'));
  const o = await db.order.findUnique({ where: { id: orderId } });
  if (!o) redirect('/admin');
  let status = o.status;
  let detail: string | null = null;
  const data: { status?: string; cancelRequested?: null } = {};
  if (act === 'advance') {
    const nx = nextStatus(o.status);
    if (!nx || o.cancelRequested) redirect(back(form, `/admin/orders/${orderId}`));
    // leaving the factory needs the exit check: every carton ticked or scanned by a checker
    if (o.status === 'READY_TO_SHIP') {
      const open = await db.orderLine.count({ where: { orderId, checkedCartons: { lt: db.orderLine.fields.cartons } } });
      if (open) redirect(back(form, `/admin/orders/${orderId}`));
    }
    status = nx;
  } else if (act === 'reject') {
    if (o.status !== 'PENDING_APPROVAL') redirect(back(form, `/admin/orders/${orderId}`));
    status = 'REJECTED';
    detail = String(form.get('reason') || '').slice(0, 300) || null;
  } else if (act === 'cancel_ok') {
    if (!o.cancelRequested || !isOpen(o.status)) redirect(back(form, `/admin/orders/${orderId}`));
    status = 'CANCELLED';
  } else {
    if (!o.cancelRequested) redirect(back(form, `/admin/orders/${orderId}`));
    data.cancelRequested = null;
    detail = 'בקשת הביטול נדחתה';
  }
  if (status !== o.status) data.status = status;
  // optimistic check: only update if nobody changed the order meanwhile
  const r = await db.order.updateMany({ where: { id: orderId, updatedAt: o.updatedAt }, data });
  if (r.count) {
    await db.orderEvent.create({ data: { orderId, actorId: u.id, action: act, detail: detail || STATUS_HE[status] } });
    await audit(`order.${act}`, u.id, orderId, status);
    if (status !== o.status && ['APPROVED', 'IN_TRANSIT', 'DELIVERED', 'REJECTED', 'CANCELLED'].includes(status))
      await notifyOrder(orderId, status as 'APPROVED', status === 'REJECTED' ? detail : null);
  }
  revalidatePath('/admin', 'layout');
  redirect(back(form, `/admin/orders/${orderId}`));
}

const customerSchema = z.object({ name: z.string().trim().min(2).max(120), taxId: z.string().trim().max(20).optional() });
export async function createCustomer(form: FormData) {
  const u = await requireStaff(true);
  const p = customerSchema.parse({ name: form.get('name'), taxId: form.get('taxId') || undefined });
  const c = await db.customer.create({ data: { name: p.name, taxId: p.taxId || null } });
  await audit('customer.create', u.id, c.id, p.name);
  redirect(`/admin/customers/${c.id}`);
}

const siteSchema = z.object({
  customerId: id,
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(3).max(200),
  city: z.string().trim().min(2).max(80),
  note: z.string().trim().max(200).optional(),
});
export async function addSite(form: FormData) {
  const u = await requireStaff(true);
  const p = siteSchema.parse(Object.fromEntries(['customerId', 'name', 'address', 'city', 'note'].map((k) => [k, form.get(k) || undefined])));
  const s = await db.site.create({ data: { ...p, note: p.note || null } });
  await audit('site.create', u.id, s.id, p.name);
  revalidatePath(`/admin/customers/${p.customerId}`);
}

export async function toggleSite(form: FormData) {
  const u = await requireStaff(true);
  const s = await db.site.findUniqueOrThrow({ where: { id: id.parse(form.get('siteId')) } });
  await db.site.update({ where: { id: s.id }, data: { active: !s.active } });
  await audit('site.toggle', u.id, s.id, String(!s.active));
  revalidatePath(`/admin/customers/${s.customerId}`);
}

const userSchema = z.object({
  email: z.string().trim().email().max(200),
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(20).optional(),
});
/** Adds a person who may sign in. Customers get role CUSTOMER tied to their business; staff are added by an admin. */
export async function addUser(form: FormData) {
  const u = await requireStaff(true);
  const p = userSchema.parse({ email: form.get('email'), name: form.get('name'), phone: form.get('phone') || undefined });
  const customerId = form.get('customerId') ? id.parse(form.get('customerId')) : null;
  const role = customerId ? 'CUSTOMER' : z.enum(['STAFF', 'ADMIN', 'CHECKER', 'DRIVER']).parse(form.get('role'));
  const email = normEmail(p.email);
  const exists = await db.user.findUnique({ where: { email } });
  const to = customerId ? `/admin/customers/${customerId}` : '/admin/staff';
  if (exists) redirect(`${to}?e=exists`);
  const nu = await db.user.create({ data: { email, name: p.name, phone: p.phone || null, role, customerId } });
  await audit('user.create', u.id, nu.id, `${role} ${email}`);
  // the new user gets an email with a link to choose a password
  const inv = await sendInvite(nu.id);
  redirect(`${to}?invite=${inv.mailed ? 'sent' : 'nomail'}`);
}

export async function toggleUser(form: FormData) {
  const u = await requireStaff(true);
  const target = await db.user.findUniqueOrThrow({ where: { id: id.parse(form.get('userId')) } });
  if (target.id === u.id) redirect('/admin/staff?e=self');
  await db.user.update({ where: { id: target.id }, data: { active: !target.active } });
  if (target.active) await db.session.deleteMany({ where: { userId: target.id } });
  await audit('user.toggle', u.id, target.id, String(!target.active));
  revalidatePath('/admin', 'layout');
}

export async function toggleProduct(form: FormData) {
  const u = await requireStaff(true);
  const p = await db.product.findUniqueOrThrow({ where: { id: id.parse(form.get('productId')) } });
  await db.product.update({ where: { id: p.id }, data: { active: !p.active } });
  await audit('product.toggle', u.id, p.id, String(!p.active));
  revalidatePath('/admin/catalog');
}

const stickerSchema = z.object({
  w: z.coerce.number().int().min(20).max(150),
  h: z.coerce.number().int().min(15).max(150),
  unit: z.enum(['kg', 'cartons', 'trays']),
  sheet: z.enum(['roll', 'a4']),
  bsd: z.boolean(),
  barcode: z.boolean(),
  cols: z.coerce.number().int().min(1).max(6),
  across: z.coerce.number().int().min(1).max(4),
  gap: z.coerce.number().min(0).max(20),
  brand: z.string().trim().max(30),
});
/** Production sticker size and contents, set once to match the label roll in the printer. */
export async function saveStickerSettings(form: FormData) {
  const u = await requireStaff(true);
  const s = stickerSchema.parse({
    w: form.get('w'),
    h: form.get('h'),
    unit: form.get('unit'),
    sheet: form.get('sheet') || 'roll',
    bsd: form.get('bsd') === 'on',
    barcode: form.get('barcode') === 'on',
    cols: form.get('cols') || 2,
    across: form.get('across') || 2,
    gap: form.get('gap') ?? 3,
    brand: String(form.get('brand') ?? ''),
  });
  await db.setting.upsert({ where: { key: 'stickers' }, update: { value: JSON.stringify(s) }, create: { key: 'stickers', value: JSON.stringify(s) } });
  await audit('settings.stickers', u.id, undefined, JSON.stringify(s));
  redirect(back(form, '/admin/stickers'));
}

/** Shelf life in days from production, printed as the expiry date on the carton label. Empty clears it. */
export async function setShelfLife(form: FormData) {
  const u = await requireStaff(true);
  const productId = id.parse(form.get('productId'));
  const raw = String(form.get('days') || '').trim();
  const days = raw === '' ? null : z.coerce.number().int().min(1).max(365).parse(raw);
  await db.product.update({ where: { id: productId }, data: { shelfLifeDays: days } });
  await audit('product.shelf_life', u.id, productId, String(days ?? ''));
  revalidatePath('/admin/catalog');
}

/** Yochananof's item code for one dish. Digits only; empty clears it. */
export async function setYochananofCode(form: FormData) {
  const u = await requireStaff(true);
  const productId = id.parse(form.get('productId'));
  const raw = String(form.get('code') || '').trim();
  const code =
    raw === ''
      ? null
      : z
          .string()
          .regex(/^\d{4,13}$/)
          .parse(raw);
  await db.product.update({ where: { id: productId }, data: { yochananofCode: code } });
  await audit('product.yochananof_code', u.id, productId, code || '');
  revalidatePath('/admin/catalog');
}

/** Turns Yochananof item codes on this customer's delivery notes on or off. */
export async function toggleCustomerCodes(form: FormData) {
  const u = await requireStaff(true);
  const c = await db.customer.findUniqueOrThrow({ where: { id: id.parse(form.get('customerId')) } });
  await db.customer.update({ where: { id: c.id }, data: { yochananofCodes: !c.yochananofCodes } });
  await audit('customer.yochananof_codes', u.id, c.id, String(!c.yochananofCodes));
  revalidatePath(`/admin/customers/${c.id}`);
}

const closeSchema = z.object({
  orderId: id,
  invoiceNo: z.string().trim().min(1).max(30),
  dnNumbers: z.string().trim().min(1).max(200),
});
/** Closes a delivered order with the invoice number and delivery note number(s) issued in the factory's accounting system. */
export async function closeOrder(form: FormData) {
  const u = await requireStaff();
  const p = closeSchema.safeParse({ orderId: form.get('orderId'), invoiceNo: form.get('invoiceNo'), dnNumbers: form.get('dnNumbers') });
  const orderId = String(form.get('orderId') || '');
  if (!p.success) redirect(`/admin/orders/${encodeURIComponent(orderId)}?e=close`);
  const o = await db.order.findUnique({ where: { id: p.data.orderId } });
  if (!o) redirect('/admin');
  if (o.closedAt || !['PACKED', 'IN_TRANSIT', 'DELIVERED'].includes(o.status)) redirect(`/admin/orders/${o.id}`);
  const dn = p.data.dnNumbers
    .split(/[,\s]+/)
    .filter(Boolean)
    .join(', ');
  const r = await db.order.updateMany({
    where: { id: o.id, closedAt: null },
    data: { status: 'DELIVERED', invoiceNo: p.data.invoiceNo, dnNumbers: dn, closedAt: new Date(), closedById: u.id },
  });
  if (r.count) {
    await db.orderEvent.create({ data: { orderId: o.id, actorId: u.id, action: 'closed', detail: `חשבונית ${p.data.invoiceNo} · ת״מ ${dn}` } });
    await audit('order.close', u.id, o.id, `${p.data.invoiceNo} / ${dn}`);
    if (o.status !== 'DELIVERED') await notifyOrder(o.id, 'DELIVERED');
  }
  revalidatePath('/admin', 'layout');
  redirect(`/admin/orders/${o.id}`);
}

export type InviteState = { link?: string; mailed?: boolean; error?: string };
/** Admin only: a fresh one-time activation link for a user (7 days). The admin sends it; the user picks their own password. */
export async function inviteLinkAction(_prev: InviteState, form: FormData): Promise<InviteState> {
  const u = await requireStaff(true);
  const target = await db.user.findUnique({ where: { id: id.parse(form.get('userId')) } });
  if (!target || !target.active) return { error: 'המשתמש מושבת' };
  const inv = await sendInvite(target.id, !!target.passwordHash);
  await audit('user.invite', u.id, target.id, inv.mailed ? 'mailed' : 'link only');
  return inv;
}

/** Admin only: how many days before delivery an unapproved order starts blinking (owner, 2026-12-14). */
export async function saveUrgentDays(form: FormData) {
  const u = await requireStaff(true);
  const n = z.coerce.number().int().min(0).max(60).safeParse(form.get('days'));
  if (n.success) {
    await db.setting.upsert({
      where: { key: 'approvalAlertDays' },
      update: { value: String(n.data) },
      create: { key: 'approvalAlertDays', value: String(n.data) },
    });
    await audit('settings.approval_alert_days', u.id, undefined, String(n.data));
  }
  revalidatePath('/admin', 'layout');
  const back = String(form.get('back') || '');
  redirect(back.startsWith('/admin') ? back : '/admin');
}
