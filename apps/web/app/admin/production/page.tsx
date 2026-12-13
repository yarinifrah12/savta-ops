import AutoSubmit from '@/components/AutoSubmit';
import { db } from '@/lib/db';
import { orderDays, validIso } from '@/lib/admin-q';
import { fmtDate } from '@/lib/orders';
import Link from 'next/link';
import PrintButton from '@/components/PrintButton';

/** Production for one delivery day: kg per dish (cartons × 4 trays × tray weight), summed over all live orders. */
export default async function Production({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const sp = await searchParams;
  const days = await orderDays();
  const day = validIso(sp.d) || days[0];
  const lines = day
    ? await db.orderLine.findMany({
        where: { order: { deliveryDate: new Date(`${day}T00:00:00Z`), status: { in: ['APPROVED', 'IN_PRODUCTION', 'READY_TO_SHIP', 'PENDING_APPROVAL'] } } },
        include: { product: true, order: { select: { status: true } } },
      })
    : [];
  const rows = new Map<string, { sku: string; name: string; cat: string; trays: number; kg: number; pending: number }>();
  for (const l of lines) {
    const r = rows.get(l.productId) || { sku: l.product.sku, name: l.product.name, cat: l.product.category, trays: 0, kg: 0, pending: 0 };
    const trays = l.cartons * 4;
    if (l.order.status === 'PENDING_APPROVAL') r.pending += trays * Number(l.product.trayKg);
    else {
      r.trays += trays;
      r.kg += trays * Number(l.product.trayKg);
    }
    rows.set(l.productId, r);
  }
  const list = [...rows.values()].sort((a, b) => a.cat.localeCompare(b.cat, 'he') || a.sku.localeCompare(b.sku));
  const total = list.reduce((s, r) => s + r.kg, 0);
  const kg = (n: number) => n.toLocaleString('he-IL', { maximumFractionDigits: 1 });
  return (
    <>
      <div className="adm-bar">
        <h1>דוח ייצור {day ? `ל${fmtDate(day)}` : ''}</h1>
        <form method="get" className="inline-form no-print">
          <label htmlFor="d">יום</label>
          <select id="d" name="d" defaultValue={day}>
            {days.map((x) => (
              <option key={x} value={x}>
                {fmtDate(x)}
              </option>
            ))}
          </select>
          <AutoSubmit />
        </form>
        <span className="no-print inline-form">
          <PrintButton />
          {day && (
            <Link className="btn" href={`/admin/stickers?d=${day}`}>
              מדבקות ייצור ליום הזה
            </Link>
          )}
        </span>
      </div>
      <p className="muted">ק״ג = מספר החמגשיות × משקל יעד לחמגשית (2 ק״ג, אלא אם שונה בקטלוג). רק הזמנות שאושרו נספרות; הזמנות שממתינות לאישור מוצגות בנפרד.</p>
      {list.length === 0 ? (
        <p className="empty-state">אין הזמנות ליום הזה.</p>
      ) : (
        <table className="adm-table">
          <thead>
            <tr>
              <th>קטגוריה</th>
              <th>מק״ט</th>
              <th>מנה</th>
              <th>ק״ג לייצור</th>
              <th>ממתין לאישור (ק״ג)</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.sku}>
                <td>{r.cat}</td>
                <td>{r.sku}</td>
                <td>{r.name}</td>
                <td>
                  <b>{kg(r.kg)}</b>
                </td>
                <td className="muted">{r.pending ? kg(r.pending) : ''}</td>
              </tr>
            ))}
            <tr>
              <td colSpan={3}>
                <b>סה״כ</b>
              </td>
              <td>
                <b>{kg(total)}</b>
              </td>
              <td />
            </tr>
          </tbody>
        </table>
      )}
    </>
  );
}
