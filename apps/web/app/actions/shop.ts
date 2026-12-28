'use server';
import { revalidatePath } from 'next/cache';
import { notifyOrder, notifyStaffNewOrder } from '@/lib/notify';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { audit, requireCustomer } from '@/lib/auth';
import { db } from '@/lib/db';
import { canRequestCancel, createOrder, OrderError } from '@/lib/orders';

export async function toggleFavorite(productId: string, on: boolean) {
  const u = await requireCustomer();
  if (typeof productId !== 'string' || productId.length > 40) return;
  if (on) {
    const p = await db.product.findFirst({ where: { id: productId, active: true }, select: { id: true } });
    if (p) await db.favorite.upsert({ where: { userId_productId: { userId: u.id, productId } }, update: {}, create: { userId: u.id, productId } });
  } else {
    await db.favorite.deleteMany({ where: { userId: u.id, productId } });
  }
}

export type SubmitResult = { ok: false; error: string } | { ok: true; orderId: string };

export async function submitOrder(input: unknown): Promise<SubmitResult> {
  const u = await requireCustomer();
  try {
    const o = await createOrder({ id: u.id, customerId: u.customerId }, input);
    await notifyOrder(o.id, 'RECEIVED');
    await notifyStaffNewOrder(o.id);
    revalidatePath('/orders');
    return { ok: true, orderId: o.id };
  } catch (e) {
    if (e instanceof OrderError) return { ok: false, error: e.message };
    console.error('submitOrder', e);
    return { ok: false, error: 'לא הצלחנו לשלוח את ההזמנה. נסו שוב.' };
  }
}

export async function requestCancel(form: FormData) {
  const u = await requireCustomer();
  const id = z.string().max(40).parse(form.get('orderId'));
  const reason = String(form.get('reason') || '').trim().slice(0, 300);
  const o = await db.order.findFirst({ where: { id, customerId: u.customerId } });
  if (o && canRequestCancel(o)) {
    await db.order.update({
      where: { id },
      data: { cancelRequested: new Date(), cancelReason: reason || null, events: { create: { actorId: u.id, action: 'cancel_requested', detail: reason || null } } },
    });
    await audit('order.cancel_requested', u.id, id);
  }
  revalidatePath('/orders');
  redirect('/orders');
}
