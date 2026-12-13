import 'server-only';
import { z } from 'zod';
import {
  availableDeliveryDates,
  cartonQuantitySchema,
  DEFAULT_DELIVERY_SETTINGS,
  KG_PER_TRAY,
  TRAYS_PER_CARTON,
  weekdayOf,
} from '@savta/domain';
import { db } from './db';

export const WINDOWS = ['06:00–09:00', '09:00–12:00', '12:00–15:00'] as const;
export const CANCEL_DAYS = 7; // customers may ask to cancel until a week before delivery (owner, 2026-11-09)

/** Israel wall-clock "now" as a Date whose UTC fields hold the local time (what the domain helpers expect). */
export function israelNow(): Date {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jerusalem',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return new Date(Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute));
}

export const deliveryDates = (count = 12) => availableDeliveryDates(israelNow(), DEFAULT_DELIVERY_SETTINGS, count);

/** Simplified operational flow for the first release; labels follow the customer's 5 stages. */
export const FLOW = ['PENDING_APPROVAL', 'APPROVED', 'IN_PRODUCTION', 'READY_TO_SHIP', 'PACKED', 'IN_TRANSIT', 'DELIVERED'] as const;
export const STATUS_HE: Record<string, string> = {
  PENDING_APPROVAL: 'ממתינה לאישור',
  APPROVED: 'אושרה',
  IN_PRODUCTION: 'בייצור',
  READY_TO_SHIP: 'מוכנה למשלוח',
  PACKED: 'נארזה',
  IN_TRANSIT: 'בדרך',
  DELIVERED: 'נמסרה',
  REJECTED: 'נדחתה',
  CANCELLED: 'בוטלה',
};
export const CUSTOMER_STAGES = ['נשלחה', 'אושרה', 'בהכנה', 'נארזה', 'בדרך', 'נמסרה'];
export function customerStage(status: string): number {
  return { PENDING_APPROVAL: 0, APPROVED: 1, IN_PRODUCTION: 2, READY_TO_SHIP: 2, PACKED: 3, IN_TRANSIT: 4, DELIVERED: 5 }[status] ?? -1;
}
export function nextStatus(status: string): string | null {
  const i = FLOW.indexOf(status as (typeof FLOW)[number]);
  return i >= 0 && i < FLOW.length - 1 ? FLOW[i + 1] : null;
}
export const isOpen = (s: string) => s !== 'CANCELLED' && s !== 'REJECTED' && s !== 'DELIVERED';

export const orderNo = (n: number) => `SM-${n}`;
export const fmtDate = (d: Date | string) =>
  new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: 'UTC' }).format(
    typeof d === 'string' ? new Date(`${d}T00:00:00Z`) : d,
  );
export const isoOf = (d: Date) => d.toISOString().slice(0, 10);
export const cartonsMath = (c: number) => ({ cartons: c, trays: c * TRAYS_PER_CARTON, kg: c * TRAYS_PER_CARTON * KG_PER_TRAY });

export function daysUntil(delivery: Date): number {
  const now = israelNow();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((delivery.getTime() - today) / 86_400_000);
}
export const canRequestCancel = (o: { status: string; deliveryDate: Date; cancelRequested: Date | null }) =>
  isOpen(o.status) && !o.cancelRequested && daysUntil(o.deliveryDate) >= CANCEL_DAYS;

export const orderInputSchema = z
  .object({
    siteId: z.string().min(1).max(40),
    deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    window: z.enum(WINDOWS),
    contactName: z.string().trim().min(2, 'נא למלא שם איש קשר').max(80),
    contactPhone: z
      .string()
      .trim()
      .regex(/^0\d{1,2}-?\d{7}$/, 'מספר טלפון לא תקין'),
    contactEmail: z.string().trim().email('כתובת מייל לא תקינה').max(200),
    note: z.string().trim().max(500).optional(),
    lines: z
      .array(z.object({ productId: z.string().min(1).max(40), cartons: cartonQuantitySchema }).strict())
      .min(1, 'העגלה ריקה')
      .max(100),
  })
  .strict();
export type OrderInput = z.infer<typeof orderInputSchema>;

export class OrderError extends Error {}

/** Creates an order for the signed-in customer. Every rule is checked here on the server, not only in the page. */
export async function createOrder(user: { id: string; customerId: string }, input: unknown) {
  const parsed = orderInputSchema.safeParse(input);
  if (!parsed.success) throw new OrderError(parsed.error.issues[0]?.message || 'פרטי ההזמנה לא תקינים');
  const o = parsed.data;
  if (new Set(o.lines.map((l) => l.productId)).size !== o.lines.length) throw new OrderError('כל מנה יכולה להופיע פעם אחת');
  if (!deliveryDates(20).includes(o.deliveryDate)) throw new OrderError('תאריך האספקה כבר לא זמין. נא לבחור תאריך אחר.');

  const site = await db.site.findFirst({ where: { id: o.siteId, customerId: user.customerId, active: true } });
  if (!site) throw new OrderError('כתובת האספקה לא נמצאה');
  const products = await db.product.findMany({ where: { id: { in: o.lines.map((l) => l.productId) }, active: true } });
  if (products.length !== o.lines.length) throw new OrderError('אחת המנות כבר לא זמינה. נא לרענן את הדף.');
  const wd = weekdayOf(o.deliveryDate);
  if (DEFAULT_DELIVERY_SETTINGS.noHighSensitivityOnWeekdays.includes(wd)) {
    const hi = products.find((p) => p.sensitivity === 'גבוהה');
    if (hi) throw new OrderError(`"${hi.name}" לא מסופקת ביום ראשון`);
  }

  return db.order.create({
    data: {
      customerId: user.customerId,
      siteId: site.id,
      deliveryDate: new Date(`${o.deliveryDate}T00:00:00Z`),
      deliveryWindow: o.window,
      contactName: o.contactName,
      contactPhone: o.contactPhone,
      contactEmail: o.contactEmail.toLowerCase(),
      note: o.note || null,
      createdById: user.id,
      lines: { create: o.lines.map((l) => ({ productId: l.productId, cartons: l.cartons })) },
      events: { create: { actorId: user.id, action: 'created' } },
    },
  });
}
