'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireChecker, requireStaff } from '@/lib/auth';
import { breakCarton, dnReady, pickScan, scanCpet, undoCpet, type ScanResult } from '@/lib/factory';

const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const id = z.string().min(1).max(40);
export type ScanState = (ScanResult & { at: number }) | null;
const done = (r: ScanResult): ScanState => ({ ...r, at: Date.now() });

export async function cpetScanAction(_p: ScanState, form: FormData): Promise<ScanState> {
  const u = await requireChecker();
  const day = iso.safeParse(form.get('day'));
  if (!day.success) return done({ ok: false, msg: 'לא נבחר יום אספקה' });
  const r = await scanCpet(day.data, String(form.get('code') || ''), String(form.get('weight') || ''), u.id);
  revalidatePath('/factory/cpet');
  return done(r);
}

export async function cpetUndoAction(_p: ScanState, form: FormData): Promise<ScanState> {
  const u = await requireStaff();
  const r = await undoCpet(String(form.get('code') || ''), String(form.get('reason') || ''), u.id);
  revalidatePath('/factory/cpet');
  return done(r);
}

export async function pickScanAction(_p: ScanState, form: FormData): Promise<ScanState> {
  const u = await requireChecker();
  const r = await pickScan(id.parse(form.get('orderId')), String(form.get('code') || ''), u.id);
  revalidatePath('/factory/pick', 'layout');
  return done(r);
}

export async function breakCartonAction(_p: ScanState, form: FormData): Promise<ScanState> {
  const u = await requireStaff();
  const r = await breakCarton(id.parse(form.get('cartonId')), String(form.get('reason') || ''), u.id);
  revalidatePath('/factory/pick', 'layout');
  return done(r);
}

/** The person at the printer confirms the label really printed. Never marked printed without this. */
export async function confirmPrinted(form: FormData) {
  const u = await requireChecker();
  const cartonId = id.parse(form.get('cartonId'));
  const again = form.get('again') === '1';
  const c = await db.carton.update({ where: { id: cartonId }, data: { prints: { increment: 1 } } });
  await db.auditLog.create({ data: { action: again ? 'label.reprint' : 'label.print', actorId: u.id, target: cartonId, detail: String(c.prints) } });
  revalidatePath('/factory/pick', 'layout');
  const back = String(form.get('back') || '');
  redirect(back.startsWith('/factory/') ? back : '/factory/pick');
}

/**
 * Reserves CPET label numbers for a delivery day: per dish, the next free numbers for SKU + production date.
 * The counter lives in Setting "cpetSeq:SKU-YYMMDD" and only goes up, so printed codes never repeat.
 */
export async function reserveCpetLabels(form: FormData) {
  const u = await requireChecker();
  const day = iso.parse(form.get('day'));
  const prod = iso.parse(form.get('prod'));
  const yymmdd = prod.slice(2).replace(/-/g, '');
  const parts: string[] = [];
  for (const [k, v] of form.entries()) {
    const sku = k.match(/^n_(\d{3})$/)?.[1];
    const n = Math.min(400, Math.max(0, Math.floor(Number(v) || 0)));
    if (!sku || !n) continue;
    const key = `cpetSeq:${sku}-${yymmdd}`;
    const from = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
      const row = await tx.setting.findUnique({ where: { key } });
      const last = row ? Number(row.value) || 0 : 0;
      if (last + n > 9999) return null;
      await tx.setting.upsert({ where: { key }, update: { value: String(last + n) }, create: { key, value: String(last + n) } });
      return last + 1;
    });
    if (from) parts.push(`${sku}:${yymmdd}:${from}:${n}`);
  }
  await db.auditLog.create({ data: { action: 'cpet.labels', actorId: u.id, target: day, detail: parts.join(',') } });
  redirect(`/factory/cpet/labels?d=${day}&p=${prod}&b=${parts.join(',')}`);
}

/** Saves the delivery note number(s) from the accounting system once picking is complete. */
export async function setDnAction(form: FormData) {
  const u = await requireChecker();
  const orderId = id.safeParse(form.get('orderId'));
  if (!orderId.success) redirect('/factory/pick');
  const back = String(form.get('back') || '') === 'admin' ? `/admin/orders/${orderId.data}` : `/factory/pick/${orderId.data}`;
  const raw = z.string().trim().min(1).max(200).safeParse(form.get('dnNumbers'));
  if (!raw.success) redirect(`${back}?e=dn`);
  const dn = raw.data
    .split(/[,\s]+/)
    .filter(Boolean)
    .join(', ');
  const o = await db.order.findUnique({
    where: { id: orderId.data },
    include: { lines: { select: { cartons: true } }, cartons: { select: { closedAt: true } } },
  });
  if (!o) redirect('/factory/pick');
  const total = o.lines.reduce((s, l) => s + l.cartons, 0);
  const closed = o.cartons.filter((c) => c.closedAt).length;
  if (!dnReady(o, closed, total)) redirect(`${back}?e=dnwait`);
  if (o.dnNumbers === dn) redirect(back);
  await db.order.update({ where: { id: o.id }, data: { dnNumbers: dn } });
  await db.orderEvent.create({ data: { orderId: o.id, actorId: u.id, action: 'dn', detail: `${o.dnNumbers ? 'עודכן' : 'הוזן'} מס׳ תעודת משלוח ${dn}` } });
  await db.auditLog.create({ data: { action: 'order.dn', actorId: u.id, target: o.id, detail: dn } });
  revalidatePath('/factory/pick', 'layout');
  revalidatePath('/admin', 'layout');
  redirect(`${back}?ok=dn`);
}
