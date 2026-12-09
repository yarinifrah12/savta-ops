'use server';
import { revalidatePath } from 'next/cache';
import { notifyOrder } from '@/lib/notify';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { audit, requireChecker } from '@/lib/auth';
import { db } from '@/lib/db';

const id = z.string().min(1).max(40);
const CHECKABLE = ['IN_PRODUCTION', 'READY_TO_SHIP'];
const go = (orderId: string, m?: string) => redirect(`/check/${orderId}${m ? `?m=${m}` : ''}`);

async function loadOrder(orderId: string) {
  const o = await db.order.findUnique({ where: { id: orderId }, include: { lines: { include: { product: true } } } });
  if (!o) redirect('/check');
  if (!CHECKABLE.includes(o.status) || o.cancelRequested) go(o.id, 'locked');
  return o;
}

/** Adds (+1) or removes (-1) one checked carton on a line. Never goes below 0 or above the ordered cartons. */
async function bump(lineId: string, delta: 1 | -1, userId: string, how: string) {
  const r = await db.orderLine.updateMany({
    where: delta === 1 ? { id: lineId, checkedCartons: { lt: db.orderLine.fields.cartons } } : { id: lineId, checkedCartons: { gt: 0 } },
    data: { checkedCartons: { increment: delta } },
  });
  if (r.count) await audit(delta === 1 ? 'check.carton' : 'check.undo', userId, lineId, how);
  return r.count > 0;
}

export async function tickLine(form: FormData) {
  const u = await requireChecker();
  const o = await loadOrder(id.parse(form.get('orderId')));
  const line = o.lines.find((l) => l.id === form.get('lineId'));
  if (!line) go(o.id);
  const delta = form.get('dir') === 'down' ? -1 : 1;
  const ok = await bump(line!.id, delta, u.id, 'tick');
  revalidatePath(`/check/${o.id}`);
  go(o.id, ok ? undefined : delta === 1 ? 'full' : undefined);
}

/**
 * A scan from a USB/Bluetooth barcode reader (it types the code and presses Enter).
 * Accepted: our sticker barcode "SKU-YYMMDD", a plain SKU, or the customer's item code when it points to exactly one dish in this order.
 */
export async function scanCode(form: FormData) {
  const u = await requireChecker();
  const o = await loadOrder(id.parse(form.get('orderId')));
  const raw = String(form.get('code') || '').trim().slice(0, 40);
  // a carton label from picking: CT-000123 → that carton, once
  const ct = raw.toUpperCase().match(/^CT-(\d{6})$/);
  if (ct) {
    const c = await db.carton.findUnique({ where: { seq: Number(ct[1]) }, include: { product: true } });
    if (!c || c.orderId !== o.id || !c.closedAt) go(o.id, 'nomatch');
    const line = o.lines.find((l) => l.productId === c!.productId);
    const r = await db.carton.updateMany({ where: { id: c!.id, checkedAt: null }, data: { checkedAt: new Date() } });
    if (!r.count) go(o.id, 'dupcarton');
    const ok = line ? await bump(line.id, 1, u.id, `scan ${raw}`) : false;
    if (!ok) await db.carton.update({ where: { id: c!.id }, data: { checkedAt: null } });
    revalidatePath(`/check/${o.id}`);
    go(o.id, ok ? `ok-${c!.product.sku}` : 'full');
  }
  const sku = raw.match(/^(\d{3})(?:-\d{6})?$/)?.[1];
  let hits = sku ? o.lines.filter((l) => l.product.sku === sku) : o.lines.filter((l) => l.product.yochananofCode === raw);

  if (hits.length !== 1) go(o.id, hits.length > 1 ? 'ambiguous' : 'nomatch');
  const ok = await bump(hits[0].id, 1, u.id, `scan ${raw}`);
  revalidatePath(`/check/${o.id}`);
  go(o.id, ok ? `ok-${hits[0].product.sku}` : 'full');
}

/** All cartons checked: the order leaves the factory (status "בדרך"). */
export async function finishCheck(form: FormData) {
  const u = await requireChecker();
  const o = await loadOrder(id.parse(form.get('orderId')));
  if (o.status !== 'READY_TO_SHIP' || o.lines.some((l) => l.checkedCartons < l.cartons)) go(o.id, 'notdone');
  const r = await db.order.updateMany({ where: { id: o.id, status: 'READY_TO_SHIP', updatedAt: o.updatedAt }, data: { status: 'IN_TRANSIT' } });
  if (r.count) {
    const total = o.lines.reduce((s, l) => s + l.cartons, 0);
    await db.orderEvent.create({ data: { orderId: o.id, actorId: u.id, action: 'checked', detail: `${total} קרטונים נבדקו ויצאו` } });
    await audit('order.checked_out', u.id, o.id, String(total));
    await notifyOrder(o.id, 'IN_TRANSIT');
  }
  revalidatePath('/check', 'layout');
  revalidatePath('/admin', 'layout');
  redirect('/check?done=1');
}
