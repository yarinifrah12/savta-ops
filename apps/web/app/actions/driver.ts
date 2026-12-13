'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { audit, requireDriver } from '@/lib/auth';
import { db } from '@/lib/db';
import { notifyOrder } from '@/lib/notify';

/** The driver leaves with a collected order: נארזה → בדרך, and the customer gets the "on the way" email. */
export async function driverDepart(form: FormData) {
  const u = await requireDriver();
  const orderId = z.string().min(1).max(40).parse(form.get('orderId'));
  const r = await db.order.updateMany({ where: { id: orderId, status: 'PACKED' }, data: { status: 'IN_TRANSIT' } });
  if (r.count) {
    await db.orderEvent.create({ data: { orderId, actorId: u.id, action: 'depart', detail: 'הנהג יצא לדרך' } });
    await audit('order.depart', u.id, orderId);
    await notifyOrder(orderId, 'IN_TRANSIT');
  }
  revalidatePath('/driver');
  revalidatePath('/admin', 'layout');
  redirect(r.count ? '/driver?ok=1' : '/driver?m=gone');
}
