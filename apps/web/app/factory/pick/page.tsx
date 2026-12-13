import AutoSubmit from '@/components/AutoSubmit';
import Link from 'next/link';
import { db } from '@/lib/db';
import { orderDays, validIso } from '@/lib/admin-q';
import { fmtDate, orderNo, STATUS_HE } from '@/lib/orders';
import { PICK_STATUSES } from '@/lib/factory';

/** Picking list: the orders of one delivery day and how many of their cartons are closed. */
export default async function PickList({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const sp = await searchParams;
  const days = await orderDays();
  const day = validIso(sp.d) || days[0];
  const orders = day
    ? await db.order.findMany({
        where: { deliveryDate: new Date(`${day}T00:00:00Z`), status: { in: [...PICK_STATUSES, 'IN_TRANSIT'] } },
        include: { site: true, customer: true, lines: true, cartons: { select: { closedAt: true } } },
        orderBy: [{ site: { name: 'asc' } }],
      })
    : [];
  return (
    <>
      <div className="adm-bar">
        <h1>ליקוט</h1>
        <form method="get" className="inline-form">
          <label htmlFor="d">אספקה</label>
          <select id="d" name="d" defaultValue={day}>
            {days.map((x) => (
              <option key={x} value={x}>
                {fmtDate(x)}
              </option>
            ))}
          </select>
          <AutoSubmit />
        </form>
      </div>
      <p className="muted">קרטון = 4 CPET מאותה מנה ומאותו תאריך ייצור. הקרטון נסגר לבד בסריקה הרביעית, והמדבקה שלו יוצאת להדפסה.</p>
      {orders.length === 0 ? (
        <p className="empty-state">אין הזמנות מאושרות לליקוט ביום הזה.</p>
      ) : (
        <table className="adm-table">
          <thead>
            <tr>
              <th>הזמנה</th>
              <th>כתובת</th>
              <th>קרטונים</th>
              <th>CPET</th>
              <th>נסגרו</th>
              <th>מצב</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => {
              const total = o.lines.reduce((s, l) => s + l.cartons, 0);
              const closed = o.cartons.filter((c) => c.closedAt).length;
              return (
                <tr key={o.id} className={closed >= total ? 'chk-done' : ''}>
                  <td>
                    <Link href={`/factory/pick/${o.id}`}>{orderNo(o.number)}</Link>
                  </td>
                  <td>
                    {o.site.name}
                    <br />
                    <small className="muted">{o.customer.name}</small>
                  </td>
                  <td>{total}</td>
                  <td>{total * 4}</td>
                  <td>
                    <b>
                      {closed}/{total}
                    </b>
                  </td>
                  <td>{o.status === 'IN_TRANSIT' ? 'יצאה' : closed >= total ? 'הליקוט הושלם' : o.cancelRequested ? 'בקשת ביטול' : STATUS_HE[o.status]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
