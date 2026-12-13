import Link from 'next/link';
import { db } from '@/lib/db';
import { ordersQuery, ordersWhere, qs } from '@/lib/admin-q';
import StatusPill from '@/components/StatusPill';
import OrdersTabs from '../OrdersTabs';
import AutoSubmit from '@/components/AutoSubmit';
import { fmtDate, isoOf, israelNow, orderNo, STATUS_HE } from '@/lib/orders';

export const dynamic = 'force-dynamic';

const short = (d: Date, tz = 'UTC') =>
  new Intl.DateTimeFormat('he-IL', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    timeZone: tz,
  }).format(d);
const STATUS_ORDER = ['PENDING_APPROVAL', 'APPROVED', 'IN_PRODUCTION', 'READY_TO_SHIP', 'IN_TRANSIT', 'DELIVERED', 'REJECTED', 'CANCELLED'];

function quickRanges() {
  const n = israelNow();
  const t = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
  const d = (k: number) => isoOf(new Date(t.getTime() + k * 86400000));
  const dow = t.getUTCDay(); // 0 = Sunday
  return [
    ['היום', d(0), d(0)],
    ['מחר', d(1), d(1)],
    ['השבוע', d(-dow), d(6 - dow)],
    ['7 הימים הבאים', d(0), d(7)],
    ['30 הימים האחרונים', d(-30), d(0)],
  ] as const;
}

export default async function AllOrders({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const f = ordersQuery(await searchParams);
  const [customers, counts, total, orders] = await Promise.all([
    db.customer.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
    db.order.groupBy({
      by: ['status'],
      where: ordersWhere(f, false),
      _count: { _all: true },
    }),
    db.order.count({ where: ordersWhere(f) }),
    db.order.findMany({
      where: ordersWhere(f),
      orderBy: [{ deliveryDate: 'desc' }, { number: 'desc' }],
      take: 300,
      include: { customer: true, site: true, lines: true },
    }),
  ]);
  const cnt = Object.fromEntries(counts.map((c) => [c.status, c._count._all]));
  const all = counts.reduce((s, c) => s + c._count._all, 0);
  const cancelReq = await db.order.count({
    where: {
      ...ordersWhere(f, false),
      cancelRequested: { not: null },
      status: { notIn: ['CANCELLED', 'REJECTED', 'DELIVERED'] },
    },
  });
  const cartons = orders.reduce((s, o) => s + o.lines.reduce((t, l) => t + l.cartons, 0), 0);
  const chips: [string, string][] = [];
  if (f.from || f.to)
    chips.push([
      `${f.by === 'created' ? 'הוזמן' : 'אספקה'}: ${f.from ? fmtDate(f.from) : '…'} עד ${f.to ? fmtDate(f.to) : '…'}`,
      qs(f, { from: undefined, to: undefined }),
    ]);
  if (f.c) chips.push([`לקוח: ${customers.find((c) => c.id === f.c)?.name || '?'}`, qs(f, { c: undefined })]);
  if (f.s) chips.push([`סטטוס: ${f.s === 'CANCEL_REQ' ? 'בקשת ביטול' : STATUS_HE[f.s] || f.s}`, qs(f, { s: undefined })]);
  if (f.q) chips.push([`חיפוש: ${f.q}`, qs(f, { q: undefined })]);

  return (
    <>
      <div className="ord-head">
        <h1>הזמנות</h1>
        <OrdersTabs active="all" />
        <div className="end">
          <a className="btn-ghost sm" href={`/admin/orders/export${qs(f)}`} download>
            ייצוא לאקסל (CSV)
          </a>
        </div>
      </div>

      <form method="get" className="card-box orders-filter" aria-label="סינון הזמנות">
        <div className="of-row">
          <label>
            לפי
            <select name="by" defaultValue={f.by}>
              <option value="delivery">תאריך אספקה</option>
              <option value="created">תאריך הזמנה</option>
            </select>
          </label>
          <label>
            מתאריך
            <input type="date" name="from" defaultValue={f.from} />
          </label>
          <label>
            עד תאריך
            <input type="date" name="to" defaultValue={f.to} />
          </label>
          <label>
            לקוח
            <select name="c" defaultValue={f.c || ''}>
              <option value="">כל הלקוחות</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            סטטוס
            <select name="s" defaultValue={f.s || ''}>
              <option value="">כל הסטטוסים</option>
              {STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {STATUS_HE[s]}
                </option>
              ))}
              <option value="CANCEL_REQ">בקשת ביטול</option>
            </select>
          </label>
          <label className="of-q">
            חיפוש
            <input type="search" name="q" defaultValue={f.q} placeholder="מס׳ הזמנה, לקוח, סניף, חשבונית" />
          </label>
          <AutoSubmit label="סינון" />
          {chips.length > 0 && (
            <Link className="btn-ghost sm" href="/admin/orders">
              ניקוי
            </Link>
          )}
        </div>
        <div className="chips" aria-label="טווחים מהירים">
          {quickRanges().map(([label, a, b]) => {
            const on = f.from === a && f.to === b;
            return (
              <Link key={label} className="chip" aria-pressed={on} href={`/admin/orders${qs(f, { from: a, to: b })}`}>
                {label}
              </Link>
            );
          })}
        </div>
      </form>

      <div className="chips status-counts" aria-label="סטטוסים">
        <Link className="chip" aria-pressed={!f.s} href={`/admin/orders${qs(f, { s: undefined })}`}>
          הכול <b>{all}</b>
        </Link>
        {STATUS_ORDER.filter((s) => cnt[s]).map((s) => (
          <Link key={s} className="chip" aria-pressed={f.s === s} href={`/admin/orders${qs(f, { s })}`}>
            {STATUS_HE[s]} <b>{cnt[s]}</b>
          </Link>
        ))}
        {cancelReq > 0 && (
          <Link className="chip" aria-pressed={f.s === 'CANCEL_REQ'} href={`/admin/orders${qs(f, { s: 'CANCEL_REQ' })}`}>
            בקשת ביטול <b>{cancelReq}</b>
          </Link>
        )}
      </div>

      {chips.length > 0 && (
        <p className="active-filters">
          {chips.map(([label, href]) => (
            <Link key={label} className="chip" href={`/admin/orders${href}`} aria-label={`הסרת סינון ${label}`}>
              {label} ✕
            </Link>
          ))}
        </p>
      )}

      <p className="muted">
        {total} הזמנות · {cartons} קרטונים
        {total > orders.length ? ` · מוצגות ${orders.length} האחרונות, צמצמי את הסינון או ייצאי לאקסל` : ''}
      </p>

      {orders.length === 0 ? (
        <p className="empty-state">אין הזמנות שמתאימות לסינון.</p>
      ) : (
        <div className="table-scroll">
          <table className="adm-table compact">
            <thead>
              <tr>
                <th>הזמנה</th>
                <th>הוזמנה</th>
                <th>אספקה</th>
                <th>לקוח</th>
                <th>סניף</th>
                <th>קרטונים</th>
                <th>סטטוס</th>
                <th>חשבונית / ת. משלוח</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link href={`/admin/orders/${o.id}`}>{orderNo(o.number)}</Link>
                  </td>
                  <td>{short(o.createdAt, 'Asia/Jerusalem')}</td>
                  <td>
                    <Link href={`/admin?d=${isoOf(o.deliveryDate)}`}>{short(o.deliveryDate)}</Link>
                    <span className="sub num" dir="ltr">
                      {o.deliveryWindow}
                    </span>
                  </td>
                  <td>{o.customer.name}</td>
                  <td>
                    {o.site.name}
                    <span className="sub">{o.site.city}</span>
                  </td>
                  <td>{o.lines.reduce((s, l) => s + l.cartons, 0)}</td>
                  <td>
                    <StatusPill
                      status={o.status}
                      closed={!!o.closedAt}
                      cancelReq={!!o.cancelRequested && !['CANCELLED', 'REJECTED', 'DELIVERED'].includes(o.status)}
                    />
                  </td>
                  <td>
                    {o.invoiceNo || '—'}
                    {o.dnNumbers ? <div className="muted">{o.dnNumbers}</div> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
