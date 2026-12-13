import AutoSubmit from '@/components/AutoSubmit';
import Link from 'next/link';
import { db } from '@/lib/db';
import { orderDays, validIso } from '@/lib/admin-q';
import { fmtDate, isoOf, israelNow, nextStatus, orderNo } from '@/lib/orders';
import StatusPill, { NEXT_VERB } from '@/components/StatusPill';
import OrdersTabs from './OrdersTabs';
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
  const n = israelNow();
  const today = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
  const perDay = await db.order.groupBy({
    by: ['deliveryDate', 'status'],
    where: {
      deliveryDate: { gte: today },
      status: { notIn: ['CANCELLED', 'REJECTED'] },
    },
    _count: { _all: true },
  });
  const dayInfo = new Map<string, { n: number; pending: number }>();
  for (const r of perDay) {
    const k = isoOf(r.deliveryDate);
    const v = dayInfo.get(k) || { n: 0, pending: 0 };
    v.n += r._count._all;
    if (r.status === 'PENDING_APPROVAL') v.pending += r._count._all;
    dayInfo.set(k, v);
  }
  const strip = [...new Set([...days, ...(day ? [day] : [])])].sort();
  const live = orders.filter((o) => o.status !== 'CANCELLED' && o.status !== 'REJECTED');
  const kpi = {
    orders: live.length,
    cartons: live.reduce((s, o) => s + o.lines.reduce((t, l) => t + l.cartons, 0), 0),
    pending: live.filter((o) => o.status === 'PENDING_APPROVAL').length,
    ready: live.filter((o) => ['READY_TO_SHIP', 'IN_TRANSIT', 'DELIVERED'].includes(o.status)).length,
  };
  const wd = (iso: string) =>
    new Intl.DateTimeFormat('he-IL', {
      weekday: 'long',
      timeZone: 'UTC',
    }).format(new Date(`${iso}T00:00:00Z`));
  const dm = (iso: string) => `${Number(iso.slice(8))}.${Number(iso.slice(5, 7))}`;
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
            {pendingList.map((o) => (
              <li key={o.id}>
                <Link className="q-no" href={`/admin/orders/${o.id}`}>
                  {orderNo(o.number)}
                </Link>
                <span className="q-main">
                  <b>{o.customer.name}</b>
                  <span className="sub">
                    אספקה {fmtDate(o.deliveryDate)} · {o.lines.reduce((t, l) => t + l.cartons, 0)} קרטונים
                  </span>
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
            ))}
          </ul>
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
        {strip.length > 0 && (
          <div className="day-strip" role="list" aria-label="ימי אספקה">
            {strip.map((x) => {
              const info = dayInfo.get(x);
              return (
                <Link key={x} role="listitem" className="day-chip" href={`/admin?d=${x}`} aria-current={x === day ? 'true' : undefined}>
                  <small>{wd(x)}</small>
                  <b className="num">{dm(x)}</b>
                  <span className={`cnt${info?.pending ? ' warn' : ''}`}>
                    {info ? `${info.n} הזמנות` : 'אין הזמנות'}
                    {info?.pending ? ` · ${info.pending} ממתינות` : ''}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
        <div className="ord-head">
          <form method="get" className="day-other">
            <label htmlFor="d">יום אחר</label>
            <input id="d" name="d" type="date" defaultValue={day} />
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
                  הזמנות ב{wd(day)} {dm(day)}
                </span>
                <b className="num">{kpi.orders}</b>
              </div>
              <div className="kpi-s">
                <span>קרטונים</span>
                <b className="num">{kpi.cartons}</b>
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
