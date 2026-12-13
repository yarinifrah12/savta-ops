import Link from 'next/link';
import { db } from '@/lib/db';
import { orderDays, validIso } from '@/lib/admin-q';
import { fmtDate, isoOf, nextStatus, orderNo, STATUS_HE } from '@/lib/orders';
import { orderAction } from '@/app/actions/admin';

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const sp = await searchParams;
  const days = await orderDays();
  const day = validIso(sp.d) || days[0];
  const [pendingList, cancels, orders] = await Promise.all([
    db.order.findMany({
      where: { status: 'PENDING_APPROVAL' },
      orderBy: [{ deliveryDate: 'asc' }, { number: 'asc' }],
      include: { customer: true, lines: true },
    }),
    db.order.findMany({ where: { cancelRequested: { not: null }, status: { notIn: ['CANCELLED', 'REJECTED', 'DELIVERED'] } }, include: { customer: true } }),
    day
      ? db.order.findMany({
          where: { deliveryDate: new Date(`${day}T00:00:00Z`) },
          orderBy: [{ deliveryWindow: 'asc' }, { number: 'asc' }],
          include: { customer: true, site: true, lines: true },
        })
      : Promise.resolve([]),
  ]);
  const back = `/admin${day ? `?d=${day}` : ''}`;
  return (
    <>
      <div className="adm-bar">
        <h1>הזמנות</h1>
        <span className="muted">{pendingList.length} ממתינות לאישור</span>
        <Link className="btn-ghost sm" href="/admin/orders">
          כל ההזמנות וסינון
        </Link>
      </div>
      {pendingList.length > 0 && (
        <section className="card-box" aria-labelledby="pd-h" style={{ marginBottom: 18 }}>
          <h2 id="pd-h">הזמנות חדשות שממתינות לאישור ({pendingList.length})</h2>
          <p className="muted">מכל ימי האספקה. אחרי האישור ההזמנה מופיעה ביום האספקה שלה למטה.</p>
          <ul>
            {pendingList.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`}>{orderNo(o.number)}</Link> · {o.customer.name} · אספקה {fmtDate(o.deliveryDate)} ·{' '}
                {o.lines.reduce((t, l) => t + l.cartons, 0)} קרטונים{' '}
                {o.cancelRequested ? (
                  <span className="muted">בקשת ביטול</span>
                ) : (
                  <form action={orderAction} className="inline-form">
                    <input type="hidden" name="orderId" value={o.id} />
                    <input type="hidden" name="back" value={back} />
                    <button className="btn sm" name="act" value="advance">
                      אישור
                    </button>
                  </form>
                )}{' '}
                <Link className="btn-ghost sm" href={`/admin?d=${isoOf(o.deliveryDate)}`}>
                  ליום האספקה
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {cancels.length > 0 && (
        <section className="card-box" aria-labelledby="cx-h" style={{ marginBottom: 18 }}>
          <h2 id="cx-h">בקשות ביטול ({cancels.length})</h2>
          <ul>
            {cancels.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`}>{orderNo(o.number)}</Link> · {o.customer.name} · אספקה {fmtDate(o.deliveryDate)}
                {o.cancelReason ? ` · "${o.cancelReason}"` : ''}{' '}
                <form action={orderAction} className="inline-form">
                  <input type="hidden" name="orderId" value={o.id} />
                  <input type="hidden" name="back" value={back} />
                  <button className="btn sm" name="act" value="cancel_ok">
                    אישור ביטול
                  </button>
                  <button className="btn-ghost sm" name="act" value="cancel_no">
                    דחיית הבקשה
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
      <form className="adm-bar" method="get">
        <label htmlFor="d">יום אספקה</label>
        <select id="d" name="d" defaultValue={day}>
          {(days.includes(day || '') ? days : [day, ...days]).filter(Boolean).map((x) => (
            <option key={x} value={x}>
              {fmtDate(x!)}
            </option>
          ))}
        </select>
        <button className="btn-ghost sm">הצגה</button>
        {day && (
          <Link href={`/admin/production?d=${day}`} className="btn-ghost sm">
            דוח ייצור ליום הזה
          </Link>
        )}
      </form>
      {!day ? (
        <p className="empty-state">אין הזמנות פתוחות לימים הקרובים.</p>
      ) : (
        <div className="table-scroll">
          <table className="adm-table">
            <thead>
              <tr>
                <th>הזמנה</th>
                <th>לקוח</th>
                <th>כתובת</th>
                <th>שעה</th>
                <th>קרטונים</th>
                <th>סטטוס</th>
                <th>פעולה</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const nx = nextStatus(o.status);
                return (
                  <tr key={o.id}>
                    <td>
                      <Link href={`/admin/orders/${o.id}`}>{orderNo(o.number)}</Link>
                    </td>
                    <td>{o.customer.name}</td>
                    <td>
                      {o.site.name}
                      <br />
                      <small className="muted">{o.site.city}</small>
                    </td>
                    <td dir="ltr" style={{ textAlign: 'right' }}>
                      {o.deliveryWindow}
                    </td>
                    <td>{o.lines.reduce((s, l) => s + l.cartons, 0)}</td>
                    <td>
                      {o.closedAt ? 'נסגרה' : STATUS_HE[o.status]}
                      {o.cancelRequested && o.status !== 'CANCELLED' ? <div className="muted">בקשת ביטול</div> : null}
                    </td>
                    <td>
                      {o.status === 'READY_TO_SHIP' && o.lines.some((l) => l.checkedCartons < l.cartons) ? (
                        <Link className="btn-ghost sm" href={`/check/${o.id}`}>
                          לבדיקת יציאה
                        </Link>
                      ) : nx && !o.cancelRequested && (
                        <form action={orderAction}>
                          <input type="hidden" name="orderId" value={o.id} />
                          <input type="hidden" name="back" value={back} />
                          <button className="btn sm" name="act" value="advance" data-testid="approve-order">
                            {o.status === 'PENDING_APPROVAL' ? 'אישור' : `ל"${STATUS_HE[nx]}"`}
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
