import AutoSubmit from '@/components/AutoSubmit';
import Link from 'next/link';
import { db } from '@/lib/db';
import { dayStrip, orderDays, urgentDays, validIso } from '@/lib/admin-q';
import { currentUser } from '@/lib/auth';
import DayStrip, { dayMonth, weekday } from '@/components/DayStrip';
import { daysUntil, fmtDate, isoOf, nextStatus, orderNo } from '@/lib/orders';
import StatusPill, { NEXT_VERB } from '@/components/StatusPill';
import OrdersTabs from './OrdersTabs';
import { orderAction, saveUrgentDays } from '@/app/actions/admin';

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
    db.order.findMany({
      where: {
        cancelRequested: { not: null },
        status: { notIn: ['CANCELLED', 'REJECTED', 'DELIVERED'] },
      },
      include: { customer: true },
    }),
    day
      ? db.order.findMany({
          where: { deliveryDate: new Date(`${day}T00:00:00Z`) },
          orderBy: [{ deliveryWindow: 'asc' }, { number: 'asc' }],
          include: { customer: true, site: true, lines: true },
        })
      : Promise.resolve([]),
  ]);
  const back = `/admin${day ? `?d=${day}` : ''}`;
  const [alert, me] = await Promise.all([urgentDays(), currentUser()]);
  const isAdmin = me?.role === 'ADMIN';
  const { list: strip, info: dayInfo } = await dayStrip(day);
  const live = orders.filter((o) => o.status !== 'CANCELLED' && o.status !== 'REJECTED');
  // Owner 2026-12-14: order and carton counts are approved orders only; pending ones are shown below the number.
  const cartonsOf = (o: (typeof live)[number]) => o.lines.reduce((t, l) => t + l.cartons, 0);
  const approved = live.filter((o) => o.status !== 'PENDING_APPROVAL');
  const waiting = live.filter((o) => o.status === 'PENDING_APPROVAL');
  const kpi = {
    orders: approved.length,
    cartons: approved.reduce((s, o) => s + cartonsOf(o), 0),
    waitCartons: waiting.reduce((s, o) => s + cartonsOf(o), 0),
    pending: live.filter((o) => o.status === 'PENDING_APPROVAL').length,
    ready: live.filter((o) => ['READY_TO_SHIP', 'PACKED', 'IN_TRANSIT', 'DELIVERED'].includes(o.status)).length,
  };
  const wd = weekday;
  const dm = dayMonth;
  return (
    <>
      <div className="ord-head">
        <h1>הזמנות</h1>
        <OrdersTabs active="day" />
      </div>
      {pendingList.length > 0 && (
        <section className="queue warn" aria-labelledby="pd-h">
          <div className="queue-h">
            <h2 id="pd-h">ממתינות לאישור</h2>
            <span className="badge-n">{pendingList.length}</span>
            <span className="muted">מכל ימי האספקה</span>
          </div>
          <ul className="queue-list">
            {pendingList.map((o) => {
              const left = daysUntil(o.deliveryDate);
              const hot = left <= alert;
              return (
                <li key={o.id} className={hot ? 'urgent' : undefined}>
                  <Link className="q-no" href={`/admin/orders/${o.id}`}>
                    {orderNo(o.number)}
                  </Link>
                  <span className="q-main">
                    <b>{o.customer.name}</b>
                    <span className="sub">
                      אספקה {fmtDate(o.deliveryDate)} · {o.lines.reduce((t, l) => t + l.cartons, 0)} קרטונים
                    </span>
                    {hot && <span className="urgent-tag">{left < 0 ? 'תאריך האספקה עבר' : left === 0 ? 'אספקה היום' : `עוד ${left} ימים לאספקה`}</span>}
                  </span>
                  <span className="q-act">
                    {o.cancelRequested ? (
                      <span className="status s-danger">בקשת ביטול</span>
                    ) : (
                      <form action={orderAction}>
                        <input type="hidden" name="orderId" value={o.id} />
                        <input type="hidden" name="back" value={back} />
                        <button className="btn sm" name="act" value="advance">
                          אישור
                        </button>
                      </form>
                    )}
                    <Link className="btn-ghost sm" href={`/admin?d=${isoOf(o.deliveryDate)}`}>
                      ליום האספקה
                    </Link>
                  </span>
                </li>
              );
            })}
          </ul>
          {isAdmin && (
            <form action={saveUrgentDays} className="urgent-form">
              <input type="hidden" name="back" value={back} />
              <label htmlFor="urg">הבהוב כשהזמנה לא אושרה עד</label>
              <input id="urg" name="days" type="number" min={0} max={60} defaultValue={alert} dir="ltr" />
              <span>ימים לפני האספקה</span>
              <button className="btn-ghost sm">שמירה</button>
            </form>
          )}
        </section>
      )}
      {cancels.length > 0 && (
        <section className="queue danger" aria-labelledby="cx-h">
          <div className="queue-h">
            <h2 id="cx-h">בקשות ביטול</h2>
            <span className="badge-n">{cancels.length}</span>
          </div>
          <ul className="queue-list">
            {cancels.map((o) => (
              <li key={o.id}>
                <Link className="q-no" href={`/admin/orders/${o.id}`}>
                  {orderNo(o.number)}
                </Link>
                <span className="q-main">
                  <b>{o.customer.name}</b>
                  <span className="sub">
                    אספקה {fmtDate(o.deliveryDate)}
                    {o.cancelReason ? ` · "${o.cancelReason}"` : ''}
                  </span>
                </span>
                <form action={orderAction} className="q-act">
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
      <section aria-labelledby="day-h">
        <h2 id="day-h" className="sr-only">
          הזמנות לפי יום אספקה
        </h2>
        <DayStrip list={strip} info={dayInfo} day={day} base="/admin" />
        <div className="ord-head">
          <form method="get" className="day-other">
            <label htmlFor="d">יום אחר</label>
            <input id="d" name="d" type="date" defaultValue={day} key={day} />
            <AutoSubmit />
          </form>
          {day && (
            <div className="end">
              <Link href={`/admin/production?d=${day}`} className="btn-ghost sm">
                דוח ייצור ליום הזה
              </Link>
              <Link href={`/admin/stickers?d=${day}`} className="btn-ghost sm">
                מדבקות ייצור
              </Link>
            </div>
          )}
        </div>
        {!day ? (
          <p className="empty-state">אין הזמנות פתוחות לימים הקרובים.</p>
        ) : (
          <>
            <div className="kpis-row">
              <div className="kpi-s">
                <span>
                  הזמנות מאושרות ב{wd(day)} {dm(day)}
                </span>
                <b className="num">{kpi.orders}</b>
                {kpi.pending > 0 && <small className="kpi-sub">+{kpi.pending} בהמתנה לאישור</small>}
              </div>
              <div className="kpi-s">
                <span>קרטונים מאושרים</span>
                <b className="num">{kpi.cartons}</b>
                {kpi.waitCartons > 0 && <small className="kpi-sub">+{kpi.waitCartons} בהמתנה לאישור</small>}
              </div>
              <div className={`kpi-s${kpi.pending ? ' warn' : ''}`}>
                <span>ממתינות לאישור</span>
                <b className="num">{kpi.pending}</b>
              </div>
              <div className="kpi-s">
                <span>מוכנות / יצאו</span>
                <b className="num">{kpi.ready}</b>
              </div>
            </div>
            {orders.length === 0 ? (
              <p className="empty-state">אין הזמנות ליום הזה.</p>
            ) : (
              <div className="table-scroll">
                <table className="adm-table compact">
                  <thead>
                    <tr>
                      <th scope="col">הזמנה</th>
                      <th scope="col">לקוח</th>
                      <th scope="col">כתובת</th>
                      <th scope="col">שעה</th>
                      <th scope="col">קרטונים</th>
                      <th scope="col">סטטוס</th>
                      <th scope="col">
                        <span className="sr-only">פעולה</span>
                      </th>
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
                            <span className="sub">{o.site.city}</span>
                          </td>
                          <td dir="ltr" className="num" style={{ textAlign: 'right' }}>
                            {o.deliveryWindow}
                          </td>
                          <td className="num">{o.lines.reduce((s, l) => s + l.cartons, 0)}</td>
                          <td>
                            <StatusPill status={o.status} closed={!!o.closedAt} cancelReq={!!o.cancelRequested && o.status !== 'CANCELLED'} />
                          </td>
                          <td>
                            {o.status === 'READY_TO_SHIP' && o.lines.some((l) => l.checkedCartons < l.cartons) ? (
                              <Link className="btn-ghost sm" href={`/check/${o.id}`}>
                                לבדיקת יציאה
                              </Link>
                            ) : (
                              nx &&
                              !o.cancelRequested && (
                                <form action={orderAction}>
                                  <input type="hidden" name="orderId" value={o.id} />
                                  <input type="hidden" name="back" value={back} />
                                  <button
                                    className={o.status === 'PENDING_APPROVAL' ? 'btn sm' : 'btn-ghost sm'}
                                    name="act"
                                    value="advance"
                                    data-testid="approve-order"
                                  >
                                    {NEXT_VERB[nx] || nx}
                                  </button>
                                </form>
                              )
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
        )}
      </section>
    </>
  );
}
