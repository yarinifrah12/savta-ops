import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { ordersQuery, ordersWhere } from '@/lib/admin-q';
import { isoOf, orderNo, STATUS_HE } from '@/lib/orders';

export const dynamic = 'force-dynamic';

/** CSV of the filtered orders, one row per dish line (opens in Excel with Hebrew intact thanks to the BOM). */
export async function GET(req: Request) {
  await requireStaff();
  const sp = Object.fromEntries(new URL(req.url).searchParams.entries());
  const f = ordersQuery(sp);
  const orders = await db.order.findMany({
    where: ordersWhere(f),
    orderBy: [{ deliveryDate: 'asc' }, { number: 'asc' }],
    take: 5000,
    include: { customer: true, site: true, lines: { include: { product: true }, orderBy: { product: { sku: 'asc' } } } },
  });
  const cell = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // keep Excel from treating text as a formula
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const created = (d: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' }).format(d);
  const rows: unknown[][] = [
    ['הזמנה', 'תאריך הזמנה', 'תאריך אספקה', 'חלון', 'לקוח', 'סניף', 'עיר', 'סטטוס', 'מק"ט', 'מנה', 'קרטונים', 'מגשים', 'חשבונית', 'תעודות משלוח'],
  ];
  for (const o of orders)
    for (const l of o.lines)
      rows.push([
        orderNo(o.number),
        created(o.createdAt),
        isoOf(o.deliveryDate),
        o.deliveryWindow,
        o.customer.name,
        o.site.name,
        o.site.city,
        o.closedAt ? 'נסגרה' : STATUS_HE[o.status],
        l.product.sku,
        l.product.name,
        l.cartons,
        l.cartons * 4,
        o.invoiceNo,
        o.dnNumbers,
      ]);
  const csv = '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="orders-${isoOf(new Date())}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
