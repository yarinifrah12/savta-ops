import AutoSubmit from '@/components/AutoSubmit';
import { db } from '@/lib/db';
import { dayStrip, validIso } from '@/lib/admin-q';
import DayStrip, { dayMonth, weekday } from '@/components/DayStrip';
import Link from 'next/link';
import PrintButton from '@/components/PrintButton';

/** Production for one delivery day: kg per dish (cartons × 4 trays × tray weight), summed over all live orders. */
export default async function Production({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const sp = await searchParams;
  const { days: upcoming } = await dayStrip();
  const day = validIso(sp.d) || upcoming[0];
  const { list: strip, info } = await dayStrip(day);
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
  const trays = list.reduce((s, r) => s + r.trays, 0);
  const pendingKg = list.reduce((s, r) => s + r.pending, 0);
  const cats = [...new Set(list.map((r) => r.cat))];
  return (
    <>
      <div className="ord-head">
        <h1>דוח ייצור</h1>
        {day && (
          <div className="end no-print">
            <PrintButton />
            <Link className="btn-ghost sm" href={`/admin/stickers?d=${day}`}>
              מדבקות ייצור ליום הזה
            </Link>
          </div>
        )}
      </div>
      <DayStrip list={strip} info={info} day={day} base="/admin/production" />
      <form method="get" className="day-other no-print" style={{ marginBottom: 14 }}>
        <label htmlFor="d">יום אחר</label>
        <input id="d" name="d" type="date" defaultValue={day} key={day} />
        <AutoSubmit />
      </form>
      {!day ? (
        <p className="empty-state">אין הזמנות לימים הקרובים.</p>
      ) : (
        <>
          <h2 className="print-only">
            דוח ייצור ל{weekday(day)} {dayMonth(day)}
          </h2>
          <div className="kpis-row">
            <div className="kpi-s">
              <span>
                ק״ג לייצור ב{weekday(day)} {dayMonth(day)}
              </span>
              <b className="num">{kg(total)}</b>
            </div>
            <div className="kpi-s">
              <span>חמגשיות</span>
              <b className="num">{trays}</b>
            </div>
            <div className="kpi-s">
              <span>סוגי מנות לייצור</span>
              <b className="num">{list.filter((r) => r.kg > 0).length}</b>
            </div>
            <div className={`kpi-s${pendingKg ? ' warn' : ''}`}>
              <span>ממתין לאישור (ק״ג)</span>
              <b className="num">{kg(pendingKg)}</b>
            </div>
          </div>
          {list.length === 0 ? (
            <p className="empty-state">אין הזמנות ליום הזה.</p>
          ) : (
            <div className="table-scroll">
              <table className="adm-table compact prod-table">
                <thead>
                  <tr>
                    <th scope="col">מק״ט</th>
                    <th scope="col">מנה</th>
                    <th scope="col">חמגשיות</th>
                    <th scope="col">ק״ג לייצור</th>
                    <th scope="col">ממתין לאישור (ק״ג)</th>
                  </tr>
                </thead>
                {cats.map((c) => {
                  const rs = list.filter((r) => r.cat === c);
                  const ck = rs.reduce((s, r) => s + r.kg, 0);
                  const cp = rs.reduce((s, r) => s + r.pending, 0);
                  return (
                    <tbody key={c}>
                      <tr className="grp">
                        <th scope="rowgroup" colSpan={3}>
                          {c}
                        </th>
                        <td className="num">
                          <b>{ck ? kg(ck) : '—'}</b>
                        </td>
                        <td className="num">{cp ? kg(cp) : ''}</td>
                      </tr>
                      {rs.map((r) => (
                        <tr key={r.sku}>
                          <td className="num">{r.sku}</td>
                          <td>{r.name}</td>
                          <td className="num">{r.trays || ''}</td>
                          <td className="num">
                            <b>{r.kg ? kg(r.kg) : '—'}</b>
                          </td>
                          <td className="num muted">{r.pending ? kg(r.pending) : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  );
                })}
                <tfoot>
                  <tr className="tot">
                    <th scope="row" colSpan={2}>
                      סה״כ
                    </th>
                    <td className="num">
                      <b>{trays}</b>
                    </td>
                    <td className="num">
                      <b>{kg(total)}</b>
                    </td>
                    <td className="num muted">{pendingKg ? kg(pendingKg) : ''}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <p className="muted small-note">
            ק״ג = מספר החמגשיות × משקל יעד לחמגשית (2 ק״ג, אלא אם שונה בקטלוג). רק הזמנות שאושרו נספרות; ממתינות לאישור מוצגות בנפרד.
          </p>
        </>
      )}
    </>
  );
}
