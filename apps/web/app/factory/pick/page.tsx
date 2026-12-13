import Link from 'next/link';
import { db } from '@/lib/db';
import { dayStrip, orderDays, validIso } from '@/lib/admin-q';
import DayStrip from '@/components/DayStrip';
import { orderNo, STATUS_HE } from '@/lib/orders';
import { PICK_STATUSES } from '@/lib/factory';

/** Picking list: the orders of one delivery day and how many of their cartons are closed. */
export default async function PickList({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const sp = await searchParams;
  const days = await orderDays();
  const day = validIso(sp.d) || days[0];
  const { list: strip, info: stripInfo } = await dayStrip(day);
  const orders = day
    ? await db.order.findMany({
        where: { deliveryDate: new Date(`${day}T00:00:00Z`), status: { in: [...PICK_STATUSES, 'PACKED', 'IN_TRANSIT'] } },
        include: { site: true, customer: true, lines: true, cartons: { select: { closedAt: true } } },
        orderBy: [{ site: { name: 'asc' } }],
      })
    : [];
  return (
    <>
      <div className="adm-bar">
        <h1>ליקוט</h1>
      </div>
      <DayStrip list={strip} info={stripInfo} day={day} base="/factory/pick" />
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
              <th>ת. משלוח</th>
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
                  <td dir="ltr">
                    {o.dnNumbers || (closed >= total || (o.status !== 'APPROVED' && o.status !== 'IN_PRODUCTION') ? <span className="muted">חסר</span> : '—')}
                  </td>
                  <td>
                    {['PACKED', 'IN_TRANSIT'].includes(o.status)
                      ? 'יצאה'
                      : closed >= total
                        ? 'הליקוט הושלם'
                        : o.cancelRequested
                          ? 'בקשת ביטול'
                          : STATUS_HE[o.status]}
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
