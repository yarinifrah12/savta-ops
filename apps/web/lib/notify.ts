import 'server-only';
import { db } from './db';
import { sendMail } from './mail';
import { baseUrl } from './auth';
import { fmtDate, orderNo } from './orders';

/**
 * Status emails to the customer (owner, 2026-12-09): the order's contact email and the user who placed it.
 * Sent only for the moments a customer cares about. Mail failures never block the order flow;
 * they are written to the audit log instead.
 */
type Kind = 'RECEIVED' | 'APPROVED' | 'IN_TRANSIT' | 'DELIVERED' | 'REJECTED' | 'CANCELLED';

const SUBJECT: Record<Kind, (no: string) => string> = {
  RECEIVED: (no) => `קיבלנו את הזמנה ${no}`,
  APPROVED: (no) => `הזמנה ${no} אושרה`,
  IN_TRANSIT: (no) => `המשלוח בדרך אליך · הזמנה ${no}`,
  DELIVERED: (no) => `הזמנה ${no} נמסרה`,
  REJECTED: (no) => `הזמנה ${no} לא אושרה`,
  CANCELLED: (no) => `הזמנה ${no} בוטלה`,
};

const BODY: Record<Kind, string> = {
  RECEIVED: 'ההזמנה התקבלה ומחכה לאישור שלנו. נעדכן כשהיא תאושר.',
  APPROVED: 'ההזמנה אושרה ונכנסה לתכנון הייצור.',
  IN_TRANSIT: 'ההזמנה יצאה מהמטבח והמשלוח בדרך אליך.',
  DELIVERED: 'ההזמנה נמסרה. בתיאבון!',
  REJECTED: 'לצערנו לא יכולנו לאשר את ההזמנה. לפרטים אפשר לפנות אלינו.',
  CANCELLED: 'ההזמנה בוטלה לפי בקשתך.',
};

export async function notifyOrder(orderId: string, kind: Kind, note?: string | null): Promise<void> {
  try {
    const o = await db.order.findUnique({
      where: { id: orderId },
      include: { site: true, createdBy: { select: { email: true, name: true } }, lines: { select: { cartons: true } } },
    });
    if (!o) return;
    const to = [...new Set([o.contactEmail, o.createdBy.email].filter(Boolean).map((e) => e.toLowerCase()))];
    const no = orderNo(o.number);
    const cartons = o.lines.reduce((s, l) => s + l.cartons, 0);
    const text = [
      `שלום ${o.contactName},`,
      '',
      BODY[kind],
      ...(note ? [`הערה: ${note}`] : []),
      '',
      `הזמנה: ${no}`,
      `אספקה: ${fmtDate(o.deliveryDate)}, ${o.deliveryWindow}`,
      `כתובת: ${o.site.name}`,
      `קרטונים: ${cartons}`,
      '',
      `לצפייה בהזמנה: ${await baseUrl()}/orders/${o.id}`,
      '',
      'סבתא מסעודי',
    ].join('\n');
    for (const addr of to) await sendMail(addr, SUBJECT[kind](no), text);
  } catch (e) {
    await db.auditLog
      .create({ data: { action: 'notify.failed', actorId: null, target: orderId, detail: `${kind}: ${e instanceof Error ? e.message : 'error'}` } })
      .catch(() => {});
  }
}

/**
 * New order alert to the operating staff (owner, 2026-12-28: "מיילים לאפרת נכנסה הזמנה חדשה").
 * Goes to every active user with role STAFF. Never blocks the order.
 */
export async function notifyStaffNewOrder(orderId: string): Promise<void> {
  try {
    const [o, staff] = await Promise.all([
      db.order.findUnique({ where: { id: orderId }, include: { site: true, customer: true, lines: { select: { cartons: true } } } }),
      db.user.findMany({ where: { role: 'STAFF', active: true }, select: { email: true } }),
    ]);
    if (!o || !staff.length) return;
    const no = orderNo(o.number);
    const cartons = o.lines.reduce((s, l) => s + l.cartons, 0);
    const text = [
      'נכנסה הזמנה חדשה שמחכה לאישור.',
      '',
      `הזמנה: ${no}`,
      `לקוח: ${o.customer.name}`,
      `כתובת: ${o.site.name}`,
      `אספקה: ${fmtDate(o.deliveryDate)}, ${o.deliveryWindow}`,
      `קרטונים: ${cartons}`,
      '',
      `לאישור ההזמנה: ${await baseUrl()}/admin/orders/${o.id}`,
    ].join('\n');
    for (const s of staff) await sendMail(s.email, `הזמנה חדשה ${no} · ${o.customer.name}`, text);
  } catch (e) {
    await db.auditLog
      .create({ data: { action: 'notify.failed', actorId: null, target: orderId, detail: `STAFF_NEW: ${e instanceof Error ? e.message : 'error'}` } })
      .catch(() => {});
  }
}
