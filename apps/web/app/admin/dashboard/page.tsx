import Link from 'next/link';
import { db } from '@/lib/db';
import { dayStrip, orderDays, urgentDays, validIso } from '@/lib/admin-q';
import DayStrip from '@/components/DayStrip';
import { daysUntil, fmtDate, orderNo, STATUS_HE } from '@/lib/orders';
import { orderAction } from '@/app/actions/admin';

/**
 * Control center (owner, 2026-11-05/09; restored in the real app 2026-12-09):
 * a picture of one delivery day. KPIs, approval queue, production per dish by category,
 * reports (top dishes, by customer) and the latest activity. Real data only.
 */
const LIVE = ['APPROVED', 'IN_PRODUCTION', 'READY_TO_SHIP'];
const kg = (n: number) => n.toLocaleString('he-IL', { maximumFractionDigits: 1 });

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const sp = await searchParams;
  const days = await orderDays();
  const day = validIso(sp.d) || days[0];
  const { list: strip, info: stripInfo } = await dayStrip(day);
  const alert = await urgentDays();
  const dayDate = day ? new Date(`${day}T00:00:00Z`) : null;
  const since = new Date(Date.now() - 30 * 86400000);

  const [pendingAll, cancels, dayOrders, inTransit, toClose, events, last30] = await Promise.all([
    db.order.findMany({
      where: { status: 'PENDING_APPROVAL' },
      orderBy: [{ deliveryDate: 'asc' }, { number: 'asc' }],
      include: { customer: true, lines: true },
    }),
    db.order.findMany({ where: { cancelRequested: { not: null }, status: { notIn: ['CANCELLED', 'REJECTED', 'DELIVERED'] } }, include: { customer: true } }),
    dayDate ? db.order.findMany({ where: { deliveryDate: dayDate }, include: { lines: { include: { product: true } } } }) : Promise.resolve([]),
    db.order.findMany({ where: { status: 'IN_TRANSIT' }, select: { number: true } }),
    db.order.count({ where: { status: { in: ['PACKED', 'IN_TRANSIT', 'DELIVERED'] }, closedAt: null } }),
    db.orderEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: { order: { select: { id: true, number: true, customer: { select: { name: true } } } } },
    }),
    db.orderLine.findMany({
      where: { order: { createdAt: { gte: since }, status: { notIn: ['REJECTED', 'CANCELLED'] } } },
      select: { cartons: true, product: { select: { name: true } }, order: { select: { customer: { select: { name: true } } } } },
    }),
  ]);
  const actors = await db.user.findMany({
    where: { id: { in: events.map((e) => e.actorId).filter((x): x is string => !!x) } },
    select: { id: true, name: true },
  });
  const actorName = new Map(actors.map((a) => [a.id, a.name]));

  // production for the chosen day: approved orders only, grouped by category
  const prod = new Map<string, Map<string, { name: string; sku: string; cartons: number; kg: number }>>();
  let dayCartons = 0;
  let dayKg = 0;
  for (const o of dayOrders) {
    if (!LIVE.includes(o.status)) continue;
    for (const l of o.lines) {
      const cat = prod.get(l.product.category) || new Map();
      const r = cat.get(l.productId) || { name: l.product.name, sku: l.product.sku, cartons: 0, kg: 0 };
      const k = l.cartons * 4 * Number(l.product.trayKg);
      r.cartons += l.cartons;
      r.kg += k;
      dayCartons += l.cartons;
      dayKg += k;
      cat.set(l.productId, r);
      prod.set(l.product.category, cat);
    }
  }
  const readyNoCheck = dayOrders.filter((o) => o.status === 'READY_TO_SHIP').length;

  const sum = (key: (l: (typeof last30)[number]) => string) => {
    const m = new Map<string, number>();
    for (const l of last30) m.set(key(l), (m.get(key(l)) || 0) + l.cartons);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  };
  const top = sum((l) => l.product.name);
  const byCust = sum((l) => l.order.customer.name);
  const bars = (rows: [string, number][]) => {
    const max = rows[0]?.[1] || 1;
    return rows.length ? (
      <div className="bars">
        {rows.map(([n, q]) => (
          <div className="bar" key={n}>
            <span className="nm">{n}</span>
            <span className="track">
              <span className="fill" style={{ width: `${(q / max) * 100}%`, display: 'block' }} />
            </span>
            <span className="v">{q} קרטונים</span>
          </div>
        ))}
      </div>
    ) : (
      <p className="muted pad">אין עדיין הזמנות ב־30 הימים האחרונים.</p>
    );
  };
  const back = `/admin/dashboard${day ? `?d=${day}` : ''}`;
  const kpi = (label: string, value: number | string, sub: string, href: string, attn = false) => (
    <Link className={`kpi${attn ? ' attn' : ''}`} href={href}>
      <span>{label}</span>
      <b>{value}</b>
      <small>{sub}</small>
    </Link>
  );

  return (
    <>
      <div className="adm-bar">
        <h1>מרכז שליטה</h1>
      </div>
      <DayStrip list={strip} info={stripInfo} day={day} base="/admin/dashboard" />

      <div className="kpis" style={{ marginBottom: 18 }}>
        {kpi('ממתינות לאישור', pendingAll.length, pendingAll.length ? 'מכל ימי האספקה' : 'הכול מאושר', '#queue', pendingAll.length > 0)}
        {kpi('בקשות ביטול', cancels.length, cancels.map((o) => orderNo(o.number)).join(', ') || 'אין', '/admin', cancels.length > 0)}
        {kpi(
          'קרטונים לייצור',
          dayCartons,
          day ? `${kg(dayKg)} ק״ג · ${fmtDate(day)}` : 'אין יום אספקה',
          day ? `/admin/production?d=${day}` : '/admin/production',
        )}
        {kpi('ממתינות לבדיקת יציאה', readyNoCheck, day ? fmtDate(day) : '—', '/check', readyNoCheck > 0)}
        {kpi('משלוחים בדרך', inTransit.length, inTransit.map((o) => orderNo(o.number)).join(', ') || '—', '/admin')}
        {kpi('לסגירה עם חשבונית', toClose, 'בדרך או נמסרו, בלי מספר חשבונית', '/admin', toClose > 0)}
      </div>

      {cancels.length > 0 && (
        <section className="box" style={{ marginBottom: 18 }}>
          <div className="box-head">
            <h2>בקשות ביטול</h2>
            <span>ההזמנה ממשיכה עד שמאשרים את הביטול</span>
          </div>
          <ul className="pad">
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
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="two" style={{ marginBottom: 18 }}>
        <section className="box" id="queue">
          <div className="box-head">
            <h2>תור אישורים</h2>
            <span>{pendingAll.length} הזמנות</span>
          </div>
          {pendingAll.length === 0 ? (
            <p className="muted pad">אין הזמנות שממתינות לאישור.</p>
          ) : (
            <div className="table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>הזמנה</th>
                    <th>לקוח</th>
                    <th>אספקה</th>
                    <th>קרטונים</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {pendingAll.map((o) => (
                    <tr key={o.id} className={daysUntil(o.deliveryDate) <= alert ? 'urgent' : undefined}>
                      <td>
                        <Link href={`/admin/orders/${o.id}`}>{orderNo(o.number)}</Link>
                      </td>
                      <td>{o.customer.name}</td>
                      <td>
                        {fmtDate(o.deliveryDate)}
                        {daysUntil(o.deliveryDate) <= alert && (
                          <>
                            {' '}
                            <span className="urgent-tag">דחוף</span>
                          </>
                        )}
                      </td>
                      <td>{o.lines.reduce((s, l) => s + l.cartons, 0)}</td>
                      <td>
                        {o.cancelRequested ? (
                          <span className="muted">בקשת ביטול</span>
                        ) : (
                          <form action={orderAction}>
                            <input type="hidden" name="orderId" value={o.id} />
                            <input type="hidden" name="back" value={back} />
                            <button className="btn sm" name="act" value="advance">
                              אישור
                            </button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="box">
          <div className="box-head">
            <h2>פעולות אחרונות</h2>
          </div>
          {events.length === 0 ? (
            <p className="muted pad">עוד אין פעולות.</p>
          ) : (
            <ul className="feed">
              {events.map((e) => (
                <li key={e.id}>
                  <span>
                    {e.createdAt.toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  </span>{' '}
                  <Link href={`/admin/orders/${e.order.id}`}>{orderNo(e.order.number)}</Link> · {e.order.customer.name} ·{' '}
                  <b>{e.action === 'created' ? 'הזמנה חדשה' : e.detail || STATUS_HE[e.action] || e.action}</b>
                  {e.actorId && actorName.get(e.actorId) ? <small> · {actorName.get(e.actorId)}</small> : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="box" style={{ marginBottom: 18 }}>
        <div className="box-head">
          <h2>ייצור {day ? `ל${fmtDate(day)}` : ''}</h2>
          <span>
            {dayCartons ? `${kg(dayKg)} ק״ג · ${dayCartons} קרטונים · ` : ''}
            {day && <Link href={`/admin/production?d=${day}`}>לדוח הייצור ולמדבקות</Link>}
          </span>
        </div>
        {prod.size === 0 ? (
          <p className="muted pad">אין מנות לייצור ליום הזה. רק הזמנות מאושרות נכנסות לייצור.</p>
        ) : (
          [...prod.entries()]
            .sort((a, b) => a[0].localeCompare(b[0], 'he'))
            .map(([cat, m]) => {
              const rows = [...m.values()].sort((a, b) => a.sku.localeCompare(b.sku));
              return (
                <details className="pt-dept" key={cat}>
                  <summary>
                    <b>{cat}</b>
                    <span>
                      {rows.length} מנות · {kg(rows.reduce((s, r) => s + r.kg, 0))} ק״ג
                    </span>
                  </summary>
                  <div className="pt-grid">
                    {rows.map((r) => (
                      <div className="pt" key={r.sku}>
                        <b className="pt-name">{r.name}</b>
                        <div className="pt-nums">
                          <span>
                            <b>{kg(r.kg)}</b>ק״ג
                          </span>
                        </div>
                        <small>
                          מק״ט {r.sku} · {r.cartons} קרטונים
                        </small>
                      </div>
                    ))}
                  </div>
                </details>
              );
            })
        )}
      </section>

      <h2 className="sec-h">דוחות · 30 הימים האחרונים</h2>
      <div className="two">
        <section className="box">
          <div className="box-head">
            <h2>המנות הנמכרות</h2>
            <span>בקרטונים</span>
          </div>
          {bars(top)}
        </section>
        <section className="box">
          <div className="box-head">
            <h2>לפי לקוח</h2>
            <span>בקרטונים</span>
          </div>
          {bars(byCust)}
        </section>
      </div>
    </>
  );
}
