import 'server-only';
import { Prisma } from '@prisma/client';
import { db } from './db';
import { isoOf, israelNow } from './orders';

/**
 * Factory flow (owner, 2026-11-09):
 * 1. CPET station: every CPET unit is scanned exactly once; counted per dish for the whole delivery day.
 * 2. Picking: a carton = exactly 4 CPET of one dish and one production date, for one order. It closes by
 *    itself on the 4th scan, gets "carton n of N" inside the order and a weight (sum of its 4 units).
 * 3. When every carton of an order is closed, the order is ready to ship (then the exit check).
 * Every rule is enforced here, on the server, inside a transaction with a lock, so two stations cannot
 * use the same unit or over-fill a dish.
 */
export const CPET_PER_CARTON = 4;
export const PICK_STATUSES = ['APPROVED', 'IN_PRODUCTION', 'READY_TO_SHIP'];
const AFTER_PICK = ['READY_TO_SHIP', 'PACKED', 'IN_TRANSIT', 'DELIVERED'];
/** The delivery note number (from the accounting system) can be entered once picking is done: every carton closed, or the order already past picking. */
export function dnReady(o: { status: string; closedAt: Date | null; cancelRequested: Date | null }, closedCartons: number, totalCartons: number) {
  if (o.closedAt || o.cancelRequested) return false;
  return AFTER_PICK.includes(o.status) || (PICK_STATUSES.includes(o.status) && totalCartons > 0 && closedCartons >= totalCartons);
}
const NEED_STATUSES = PICK_STATUSES;

export type ScanResult = { ok: boolean; msg: string; cartonId?: string };

const dayDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const cartonCode = (seq: number) => `CT-${String(seq).padStart(6, '0')}`;
export const ddmmyyyy = (d: Date) => isoOf(d).split('-').reverse().join('/');
const kgTxt = (n: number) => n.toLocaleString('he-IL', { maximumFractionDigits: 3 });

/** "003-261109-0001" → dish SKU, production date, running number. */
export function parseCpet(raw: string): { sku: string; prodDate: Date; prodIso: string } | null {
  const m = raw
    .trim()
    .toUpperCase()
    .match(/^(\d{3})-(\d{2})(\d{2})(\d{2})-(\d{4})$/);
  if (!m) return null;
  const [y, mo, d] = [2000 + Number(m[2]), Number(m[3]), Number(m[4])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return { sku: m[1], prodDate: dt, prodIso: isoOf(dt) };
}

/** CPET units each dish needs for a delivery day: approved orders × cartons × 4. */
export async function cpetNeed(iso: string): Promise<Map<string, { productId: string; sku: string; name: string; need: number }>> {
  const lines = await db.orderLine.findMany({
    where: { order: { deliveryDate: dayDate(iso), status: { in: NEED_STATUSES }, cancelRequested: null } },
    include: { product: { select: { id: true, sku: true, name: true } } },
  });
  const m = new Map<string, { productId: string; sku: string; name: string; need: number }>();
  for (const l of lines) {
    const r = m.get(l.productId) || { productId: l.productId, sku: l.product.sku, name: l.product.name, need: 0 };
    r.need += l.cartons * CPET_PER_CARTON;
    m.set(l.productId, r);
  }
  return m;
}

async function lock(tx: Prisma.TransactionClient, key: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
}

/** CPET station scan. Weight is optional (kg, up to 5); without it the unit counts at the dish's target weight. */
export async function scanCpet(iso: string, raw: string, weightRaw: string, userId: string): Promise<ScanResult> {
  const code = raw.trim().toUpperCase().slice(0, 40);
  const p = parseCpet(code);
  if (!p) return { ok: false, msg: `"${code}" אינו ברקוד CPET. המבנה: מק״ט-תאריך ייצור-מספר, למשל 003-261109-0001` };
  const product = await db.product.findUnique({ where: { sku: p.sku } });
  if (!product) return { ok: false, msg: `מק״ט ${p.sku} לא קיים בקטלוג` };
  if (p.prodIso > isoOf(israelNow())) return { ok: false, msg: 'תאריך הייצור בברקוד עתידי' };
  let w: number | null = null;
  if (weightRaw.trim()) {
    w = Number(weightRaw.trim().replace(',', '.'));
    if (!(w > 0 && w <= 5)) return { ok: false, msg: 'משקל לא תקין. משקל יחידת CPET הוא עד 5 ק״ג' };
    w = Math.round(w * 1000) / 1000;
  }
  const need = (await cpetNeed(iso)).get(product.id)?.need || 0;
  if (!need) return { ok: false, msg: `${product.name} לא נדרשת לאספקה של היום הזה` };
  return db.$transaction(async (tx) => {
    await lock(tx, `cpet:${iso}:${product.id}`);
    const was = await tx.cpetUnit.findUnique({ where: { code } });
    if (was) {
      const t = was.scannedAt.toLocaleTimeString('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' });
      return { ok: false, msg: `ה־CPET הזה כבר נסרק (${t}). סריקה כפולה לא נספרת` };
    }
    const have = await tx.cpetUnit.count({ where: { deliveryDate: dayDate(iso), productId: product.id } });
    if (have >= need) return { ok: false, msg: `כל ${need} יחידות ה־CPET של ${product.name} כבר נסרקו. יחידה עודפת לא נספרת` };
    await tx.cpetUnit.create({
      data: { code, productId: product.id, prodDate: p.prodDate, deliveryDate: dayDate(iso), weightKg: w, scannedById: userId },
    });
    await tx.auditLog.create({ data: { action: 'cpet.scan', actorId: userId, target: code, detail: iso } });
    const left = need - have - 1;
    return { ok: true, msg: `נסרק: ${product.name} · ${have + 1}/${need}${left ? ` · נותרו ${left}` : ' · המנה הושלמה'}${w ? ` · ${kgTxt(w)} ק״ג` : ''}` };
  });
}

/** Undo a CPET scan (shift manager only, reason required). A unit already in a carton cannot be undone here. */
export async function undoCpet(code: string, reason: string, userId: string): Promise<ScanResult> {
  const u = await db.cpetUnit.findUnique({ where: { code } });
  if (!u) return { ok: false, msg: 'הסריקה לא נמצאה' };
  if (u.cartonId) return { ok: false, msg: 'היחידה כבר בקרטון. קודם מפרקים את הקרטון בליקוט' };
  if (reason.trim().length < 3) return { ok: false, msg: 'צריך לכתוב סיבה לביטול' };
  await db.$transaction([
    db.cpetUnit.delete({ where: { id: u.id } }),
    db.auditLog.create({ data: { action: 'cpet.undo', actorId: userId, target: code, detail: reason.trim().slice(0, 200) } }),
  ]);
  return { ok: true, msg: `הסריקה של ${code} בוטלה` };
}

/** Picking scan: puts one scanned CPET unit into the order's open carton; the 4th unit closes the carton. */
export async function pickScan(orderId: string, raw: string, userId: string): Promise<ScanResult> {
  const code = raw.trim().toUpperCase().slice(0, 40);
  if (!parseCpet(code)) return { ok: false, msg: `"${code}" אינו ברקוד CPET` };
  return db.$transaction(async (tx) => {
    await lock(tx, `order:${orderId}`);
    const o = await tx.order.findUnique({ where: { id: orderId }, include: { lines: { include: { product: true } } } });
    if (!o) return { ok: false, msg: 'ההזמנה לא נמצאה' };
    if (!PICK_STATUSES.includes(o.status) || o.cancelRequested) return { ok: false, msg: 'אפשר ללקט רק הזמנה מאושרת, בלי בקשת ביטול' };
    await lock(tx, `unit:${code}`);
    const unit = await tx.cpetUnit.findUnique({ where: { code }, include: { product: true, carton: { include: { order: { select: { number: true } } } } } });
    if (!unit) return { ok: false, msg: 'ה־CPET הזה לא נסרק בתחנת ה־CPET. קודם סורקים אותו שם' };
    if (unit.carton) {
      if (unit.carton.orderId === o.id && !unit.carton.closedAt) return { ok: false, msg: 'ה־CPET הזה כבר בקרטון הפתוח' };
      return { ok: false, msg: `ה־CPET הזה כבר בקרטון ${cartonCode(unit.carton.seq)} (הזמנה SM-${unit.carton.order.number})` };
    }
    if (isoOf(unit.deliveryDate) !== isoOf(o.deliveryDate)) return { ok: false, msg: 'ה־CPET נסרק לאספקה של יום אחר' };
    const line = o.lines.find((l) => l.productId === unit.productId);
    if (!line) return { ok: false, msg: `${unit.product.name} לא בהזמנה הזו` };
    const open = await tx.carton.findFirst({ where: { orderId: o.id, closedAt: null }, include: { units: true, product: true } });
    if (open && open.productId !== unit.productId) return { ok: false, msg: `מוצר שונה: הקרטון הפתוח הוא ${open.product.name}. סוגרים אותו לפני מנה אחרת` };
    if (open && isoOf(open.prodDate) !== isoOf(unit.prodDate))
      return { ok: false, msg: `תאריך ייצור שונה: הקרטון הפתוח מ־${ddmmyyyy(open.prodDate)}, היחידה מ־${ddmmyyyy(unit.prodDate)}` };
    const closedOfDish = await tx.carton.count({ where: { orderId: o.id, productId: unit.productId, closedAt: { not: null } } });
    if (!open && closedOfDish >= line.cartons) return { ok: false, msg: `כל ${line.cartons} הקרטונים של ${unit.product.name} כבר נסגרו. חריגה מההזמנה נחסמת` };
    const box =
      open ||
      (await tx.carton.create({ data: { orderId: o.id, productId: unit.productId, prodDate: unit.prodDate }, include: { units: true, product: true } }));
    await tx.cpetUnit.update({ where: { id: unit.id }, data: { cartonId: box.id } });
    const count = box.units.length + 1;
    if (count < CPET_PER_CARTON) return { ok: true, msg: `${unit.product.name}: ${count}/${CPET_PER_CARTON} בקרטון` };

    // close: n = smallest free number from 1 to the order's carton total, so it stays unique
    const N = o.lines.reduce((s, l) => s + l.cartons, 0);
    const used = new Set((await tx.carton.findMany({ where: { orderId: o.id, closedAt: { not: null } }, select: { n: true } })).map((c) => c.n));
    let n = 1;
    while (used.has(n)) n++;
    const units = await tx.cpetUnit.findMany({ where: { cartonId: box.id } });
    const target = Number(unit.product.trayKg);
    const weights = units.map((x) => (x.weightKg == null ? target : Number(x.weightKg)));
    const weighed = units.filter((x) => x.weightKg != null).length;
    const kg = Math.round(weights.reduce((s, x) => s + x, 0) * 1000) / 1000;
    const src = weighed === units.length ? 'actual' : weighed === 0 ? 'target' : 'mixed';
    const closed = await tx.carton.update({ where: { id: box.id }, data: { n, closedAt: new Date(), weightKg: kg, weightSrc: src } });
    await tx.orderEvent.create({
      data: {
        orderId: o.id,
        actorId: userId,
        action: 'carton',
        detail: `קרטון ${n}/${N} נסגר (${cartonCode(closed.seq)}): ${unit.product.name}, ${kgTxt(kg)} ק״ג`,
      },
    });
    let msg = `קרטון ${n} מתוך ${N} נסגר · ${cartonCode(closed.seq)} · ${unit.product.name} · ${kgTxt(kg)} ק״ג`;
    const closedAll = await tx.carton.groupBy({ by: ['productId'], where: { orderId: o.id, closedAt: { not: null } }, _count: true });
    const byDish = new Map(closedAll.map((r) => [r.productId, r._count]));
    if (o.lines.every((l) => byDish.get(l.productId) === l.cartons) && o.status !== 'READY_TO_SHIP') {
      await tx.order.update({ where: { id: o.id }, data: { status: 'READY_TO_SHIP' } });
      await tx.orderEvent.create({ data: { orderId: o.id, actorId: userId, action: 'picked', detail: 'הליקוט הושלם, ההזמנה מוכנה למשלוח' } });
      msg += ' · הליקוט של ההזמנה הושלם';
    }
    return { ok: true, msg, cartonId: closed.id };
  });
}

/** Takes a carton apart (shift manager, reason required): its units go back to the free pool. Not after the exit check. */
export async function breakCarton(cartonId: string, reason: string, userId: string): Promise<ScanResult> {
  if (reason.trim().length < 3) return { ok: false, msg: 'צריך לכתוב סיבה לפירוק' };
  return db.$transaction(async (tx) => {
    const c = await tx.carton.findUnique({ where: { id: cartonId }, include: { order: true } });
    if (!c) return { ok: false, msg: 'הקרטון לא נמצא' };
    await lock(tx, `order:${c.orderId}`);
    if (c.checkedAt || !PICK_STATUSES.includes(c.order.status)) return { ok: false, msg: 'אי אפשר לפרק קרטון שכבר נבדק או יצא' };
    await tx.cpetUnit.updateMany({ where: { cartonId: c.id }, data: { cartonId: null } });
    await tx.carton.delete({ where: { id: c.id } });
    if (c.closedAt && c.order.status === 'READY_TO_SHIP') await tx.order.update({ where: { id: c.orderId }, data: { status: 'IN_PRODUCTION' } });
    await tx.orderEvent.create({
      data: { orderId: c.orderId, actorId: userId, action: 'carton_break', detail: `קרטון ${cartonCode(c.seq)} פורק: ${reason.trim().slice(0, 200)}` },
    });
    return { ok: true, msg: `קרטון ${cartonCode(c.seq)} פורק. היחידות חזרו לליקוט` };
  });
}
