import 'server-only';
import { db } from './db';
import type { Prisma } from '@prisma/client';
import { daysUntil, isoOf, israelNow } from './orders';

/** Delivery days that have orders, from today on, plus the chosen one. */
export async function orderDays(): Promise<string[]> {
  const now = israelNow();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const rows = await db.order.groupBy({ by: ['deliveryDate'], where: { deliveryDate: { gte: today } }, orderBy: { deliveryDate: 'asc' } });
  return rows.map((r) => isoOf(r.deliveryDate));
}
export const validIso = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);

export type StickerSettings = {
  w: number;
  h: number;
  unit: 'kg' | 'cartons' | 'trays';
  bsd: boolean;
  barcode: boolean;
  sheet: 'roll' | 'a4';
  cols: number;
  across: number;
  gap: number;
  /** Name printed before the site on every sticker, whatever the customer is called (owner, 2026-12-13: always יוחננוף). Empty = the customer's name. */
  brand: string;
};
/** cols = stickers per row on an A4 sheet (owner, 2026-12-13: 2 per row); their size follows from it, 2:1 like the 5×2.5 cm label. */
export const STICKER_DEFAULTS: StickerSettings = {
  w: 50,
  h: 25,
  unit: 'kg',
  bsd: true,
  barcode: true,
  sheet: 'roll',
  cols: 2,
  across: 2,
  gap: 3,
  brand: 'יוחננוף',
};
/** across/gap (owner, 2026-12-13 photo): the roll carries 2 labels of 50×25 mm side by side, ~3 mm apart; one printed "page" = one row. */

/** Owner 2026-12-14: an order still awaiting approval this many days (or fewer) before delivery is flagged as urgent and blinks. */
export const URGENT_DEFAULT = 7;
export async function urgentDays(): Promise<number> {
  const row = await db.setting.findUnique({ where: { key: 'approvalAlertDays' } });
  const n = Number(row?.value);
  return Number.isInteger(n) && n >= 0 && n <= 60 ? n : URGENT_DEFAULT;
}
/** Pending orders whose delivery is within the alert window (including overdue ones). */
export async function urgentPendingCount(): Promise<number> {
  const d = await urgentDays();
  const n = israelNow();
  const limit = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + d));
  return db.order.count({ where: { status: 'PENDING_APPROVAL', deliveryDate: { lte: limit } } });
}

export async function stickerSettings(): Promise<StickerSettings> {
  const row = await db.setting.findUnique({ where: { key: 'stickers' } });
  if (!row) return STICKER_DEFAULTS;
  try {
    return { ...STICKER_DEFAULTS, ...(JSON.parse(row.value) as Partial<StickerSettings>) };
  } catch {
    return STICKER_DEFAULTS;
  }
}

/** Filters for the "all orders" list and its CSV export (same query string for both). */
export type OrdersQuery = { from?: string; to?: string; c?: string; s?: string; q?: string; by?: 'delivery' | 'created' };
export function ordersQuery(sp: Record<string, string | undefined>): OrdersQuery {
  const q = (sp.q || '').trim().slice(0, 80) || undefined;
  return { from: validIso(sp.from), to: validIso(sp.to), c: sp.c || undefined, s: sp.s || undefined, q, by: sp.by === 'created' ? 'created' : 'delivery' };
}
export function ordersWhere(f: OrdersQuery, withStatus = true): Prisma.OrderWhereInput {
  const range: Prisma.DateTimeFilter = {};
  if (f.from) range.gte = new Date(`${f.from}T00:00:00Z`);
  if (f.to) range.lt = new Date(new Date(`${f.to}T00:00:00Z`).getTime() + 86400000);
  const where: Prisma.OrderWhereInput = {};
  if (f.from || f.to) {
    if (f.by === 'created') where.createdAt = range;
    else where.deliveryDate = range;
  }
  if (f.c) where.customerId = f.c;
  if (withStatus && f.s) where.status = f.s === 'CANCEL_REQ' ? undefined : f.s;
  if (withStatus && f.s === 'CANCEL_REQ') where.cancelRequested = { not: null };
  if (f.q) {
    const n = Number(f.q.replace(/^SM-?/i, ''));
    where.OR = [
      ...(Number.isInteger(n) && n > 0 ? [{ number: n }] : []),
      { customer: { name: { contains: f.q, mode: 'insensitive' } } },
      { contactName: { contains: f.q, mode: 'insensitive' } },
      { site: { name: { contains: f.q, mode: 'insensitive' } } },
      { invoiceNo: { contains: f.q } },
      { dnNumbers: { contains: f.q } },
    ];
  }
  return where;
}
export const qs = (f: OrdersQuery, extra: Partial<Record<keyof OrdersQuery, string | undefined>> = {}) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...f, ...extra })) if (v && !(k === 'by' && v === 'delivery')) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** Upcoming delivery days with their order counts, for the day buttons on the orders and production screens. */
export async function dayStrip(day?: string) {
  const days = await orderDays();
  const n = israelNow();
  const today = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
  const per = await db.order.groupBy({
    by: ['deliveryDate', 'status'],
    where: { deliveryDate: { gte: today }, status: { notIn: ['CANCELLED', 'REJECTED'] } },
    _count: { _all: true },
  });
  const alert = await urgentDays();
  const info: Record<string, { n: number; pending: number; urgent?: boolean }> = {};
  for (const r of per) {
    const k = isoOf(r.deliveryDate);
    const v = (info[k] ||= { n: 0, pending: 0 });
    v.n += r._count._all;
    if (r.status === 'PENDING_APPROVAL') {
      v.pending += r._count._all;
      if (daysUntil(r.deliveryDate) <= alert) v.urgent = true;
    }
  }
  const list = [...new Set([...days, ...(day ? [day] : [])])].sort();
  return { days, list, info };
}
