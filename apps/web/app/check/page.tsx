import Link from 'next/link';
import { db } from '@/lib/db';
import { dayStrip, orderDays, validIso } from '@/lib/admin-q';
import DayStrip from '@/components/DayStrip';
import { orderNo, STATUS_HE } from '@/lib/orders';

export default async function CheckList({ searchParams }: { searchParams: Promise<{ d?: string; done?: string }> }) {
  const sp = await searchParams;
  const days = await orderDays();
  const day = validIso(sp.d) || days[0];
  const { list: strip, info: stripInfo } = await dayStrip(day);
  const orders = day
    ? await db.order.findMany({
        where: { deliveryDate: new Date(`${day}T00:00:00Z`), status: { in: ['IN_PRODUCTION', 'READY_TO_SHIP', 'PACKED', 'IN_TRANSIT'] } },
        include: { site: true, customer: true, lines: { include: { product: { select: { sku: true, name: true } } } } },
        orderBy: [{ site: { name: 'asc' } }],
      })
    : [];
  return (
    <>
      <div className="adm-bar">
        <h1>בדיקת יציאה</h1>
      </div>
      {sp.done && (
        <p className="form-msg" role="status">
          ההזמנה נבדקה ויצאה לדרך.
        </p>
      )}
      <DayStrip list={strip} info={stripInfo} day={day} base="/check" />
      {orders.length > 0 && (
        <details className="card-box" style={{ marginBottom: 14 }}>
          <summary>
            <b>
              סיכום היום לפי מנה: {orders.reduce((s, o) => s + o.lines.reduce((t, l) => t + l.cartons, 0), 0)} קרטונים ·{' '}
              {orders.reduce((s, o) => s + o.lines.reduce((t, l) => t + l.cartons, 0), 0) * 4} CPET
            </b>
          </summary>
          <table className="adm-table" style={{ marginTop: 10 }}>
            <thead>
              <tr>
                <th>מנה</th>
                <th>קרטונים</th>
                <th>CPET</th>
                <th>נבדקו</th>
              </tr>
            </thead>
            <tbody>
              {[
                ...orders
                  .flatMap((o) => o.lines)
                  .reduce((m, l) => {
                    const r = m.get(l.product.sku) || { sku: l.product.sku, name: l.product.name, cartons: 0, checked: 0 };
                    r.cartons += l.cartons;
                    r.checked += l.checkedCartons;
                    return m.set(l.product.sku, r);
                  }, new Map<string, { sku: string; name: string; cartons: number; checked: number }>())
                  .values(),
              ]
                .sort((a, b) => a.sku.localeCompare(b.sku))
                .map((r) => (
                  <tr key={r.sku}>
                    <td>
                      <small className="muted">{r.sku}</small> {r.name}
                    </td>
                    <td>{r.cartons}</td>
                    <td>{r.cartons * 4}</td>
                    <td>
                      {r.checked}/{r.cartons}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </details>
      )}
      {orders.length === 0 ? (
        <p className="empty-state">אין הזמנות לבדיקה ביום הזה.</p>
      ) : (
        <table className="adm-table">
          <thead>
            <tr>
              <th>הזמנה</th>
              <th>כתובת</th>
              <th>קרטונים</th>
              <th>CPET</th>
              <th>נבדקו</th>
              <th>מצב</th>
              <th>
                <span className="sr-only">פעולה</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => {
              const total = o.lines.reduce((s, l) => s + l.cartons, 0);
              const done = o.lines.reduce((s, l) => s + l.checkedCartons, 0);
              return (
                <tr key={o.id}>
                  <td>
                    <Link href={`/check/${o.id}`}>{orderNo(o.number)}</Link>
                  </td>
                  <td>
                    {o.site.name}
                    <br />
                    <small className="muted">{o.customer.name}</small>
                  </td>
                  <td>{total}</td>
                  <td>{total * 4}</td>
                  <td>
                    {done}/{total}
                  </td>
                  <td>{o.status === 'PACKED' ? 'נארזה' : o.status === 'IN_TRANSIT' ? 'בדרך' : done === total ? 'מוכנה ליציאה' : STATUS_HE[o.status]}</td>
                  <td>
                    {!['PACKED', 'IN_TRANSIT'].includes(o.status) && (
                      <Link className="btn sm" href={`/check/${o.id}`}>
                        {done === 0 ? 'התחלת בדיקה' : done < total ? 'המשך בדיקה' : 'סיום ויציאה'}
                      </Link>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
