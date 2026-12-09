import Link from 'next/link';
import { db } from '@/lib/db';
import { orderDays, validIso } from '@/lib/admin-q';
import { fmtDate, orderNo, STATUS_HE } from '@/lib/orders';

export default async function CheckList({ searchParams }: { searchParams: Promise<{ d?: string; done?: string }> }) {
  const sp = await searchParams;
  const days = await orderDays();
  const day = validIso(sp.d) || days[0];
  const orders = day
    ? await db.order.findMany({
        where: { deliveryDate: new Date(`${day}T00:00:00Z`), status: { in: ['IN_PRODUCTION', 'READY_TO_SHIP', 'IN_TRANSIT'] } },
        include: { site: true, customer: true, lines: true },
        orderBy: [{ site: { name: 'asc' } }],
      })
    : [];
  return (
    <>
      <div className="adm-bar">
        <h1>בדיקת יציאה</h1>
      </div>
      {sp.done && <p className="form-msg" role="status">ההזמנה נבדקה ויצאה לדרך.</p>}
      <form method="get" className="card-box inline-form" style={{ marginBottom: 14 }}>
        <div className="fld">
          <label htmlFor="d">יום אספקה</label>
          <select id="d" name="d" defaultValue={day}>
            {days.map((x) => (
              <option key={x} value={x}>
                {fmtDate(x)}
              </option>
            ))}
          </select>
        </div>
        <button className="btn-ghost sm">הצגה</button>
      </form>
      {orders.length === 0 ? (
        <p className="empty-state">אין הזמנות לבדיקה ביום הזה.</p>
      ) : (
        <table className="adm-table">
          <thead>
            <tr>
              <th>הזמנה</th>
              <th>כתובת</th>
              <th>נבדקו</th>
              <th>מצב</th>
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
                  <td>
                    {done}/{total}
                  </td>
                  <td>{o.status === 'IN_TRANSIT' ? 'יצאה' : done === total ? 'מוכנה ליציאה' : STATUS_HE[o.status]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
