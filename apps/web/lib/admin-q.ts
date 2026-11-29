import 'server-only';
import { db } from './db';
import { isoOf, israelNow } from './orders';

/** Delivery days that have orders, from today on, plus the chosen one. */
export async function orderDays(): Promise<string[]> {
  const now = israelNow();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const rows = await db.order.groupBy({ by: ['deliveryDate'], where: { deliveryDate: { gte: today } }, orderBy: { deliveryDate: 'asc' } });
  return rows.map((r) => isoOf(r.deliveryDate));
}
export const validIso = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);
