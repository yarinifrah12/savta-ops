import Link from 'next/link';
import { db } from '@/lib/db';
import { ordersQuery, ordersWhere, qs } from '@/lib/admin-q';
import StatusPill from '@/components/StatusPill';
import OrdersTabs from '../OrdersTabs';
import { fmtDate, isoOf, israelNow, orderNo, STATUS_HE } from '@/lib/orders';

export const dynamic = 'force-dynamic';

const short = (d: Date, tz = 'UTC') =>
  new Intl.DateTimeFormat('he-IL', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    timeZone: tz,
  }).format(d);
const STATUS_ORDER = ['PENDING_APPROVAL', 'APPROVED', 'IN_PRODUCTION', 'READY_TO_SHIP', 'PACKED', 'IN_TRANSIT', 'DELIVERED', 'REJECTED', 'CANCELLED'];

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
    ['30 הימים הבאים', d(0), d(30)],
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
      </div>

      <form method="get" className="filter-card" aria-label="סינון הזמנות">
        <div className="fc-grid">
          <div className="fc-fld">
            <label htmlFor="f-by">הצג לפי</label>
            <select id="f-by" name="by" defaultValue={f.by}>
              <option value="delivery">תאריך אספקה</option>
              <option value="created">תאריך הזמנה</option>
            </select>
          </div>
          <div className="fc-fld">
            <label htmlFor="f-from">מתאריך</label>
            <input id="f-from" type="date" name="from" defaultValue={f.from} />
          </div>
          <div className="fc-fld">
            <label htmlFor="f-to">עד תאריך</label>
            <input id="f-to" type="date" name="to" defaultValue={f.to} />
          </div>
          <div className="fc-fld">
            <label htmlFor="f-c">לקוח</label>
            <select id="f-c" name="c" defaultValue={f.c || ''}>
              <option value="">כל הלקוחות</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          {f.s && <input type="hidden" name="s" value={f.s} />}
          {f.q && <input type="hidden" name="q" value={f.q} />}
        </div>
        <div className="fc-actions">
          <button className="btn sm fc-go">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" />
            </svg>
            סנן
          </button>
          <a className="btn-ghost sm" href={`/admin/orders/export${qs(f)}`} download>
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
              <path d="M14 3v6h6M12 18v-6M9 15l3 3 3-3" />
            </svg>
            ייצוא לאקסל
          </a>
          <span className="fc-quick" aria-label="טווחים מהירים">
            {quickRanges().map(([label, a, b]) => {
              const on = f.from === a && f.to === b;
              return (
                <Link key={label} className="chip" aria-pressed={on} href={`/admin/orders${qs(f, { from: a, to: b })}`}>
                  {label}
                </Link>
              );
            })}
          </span>
        </div>
      </form>

      <nav className="status-tabs" aria-label="סטטוס">
        <Link aria-current={!f.s ? 'page' : undefined} href={`/admin/orders${qs(f, { s: undefined })}`}>
          הכול <b>{all}</b>
        </Link>
        {STATUS_ORDER.map((s) => (
          <Link key={s} aria-current={f.s === s ? 'page' : undefined} href={`/admin/orders${qs(f, { s })}`}>
            {STATUS_HE[s]} <b>{cnt[s] || 0}</b>
          </Link>
        ))}
        <Link aria-current={f.s === 'CANCEL_REQ' ? 'page' : undefined} href={`/admin/orders${qs(f, { s: 'CANCEL_REQ' })}`}>
          בקשת ביטול <b>{cancelReq}</b>
        </Link>
      </nav>

      <section className="table-card" aria-label="רשימת הזמנות">
        <form method="get" className="tc-search" role="search">
          {(['by', 'from', 'to', 'c', 's'] as const).map((k) =>
            f[k] && !(k === 'by' && f[k] === 'delivery') ? <input key={k} type="hidden" name={k} value={f[k]} /> : null,
          )}
          <label htmlFor="f-q" className="sr-only">
            חיפוש
          </label>
          <input id="f-q" type="search" name="q" defaultValue={f.q} placeholder="מס׳ הזמנה, לקוח, סניף, איש קשר, חשבונית" />
          <button className="tc-search-btn" aria-label="חיפוש">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </button>
          <span className="muted tc-count">
            {total} הזמנות · {cartons} קרטונים
            {total > orders.length ? ` · מוצגות ${orders.length} האחרונות` : ''}
          </span>
        </form>
        {chips.length > 0 && (
          <div className="tc-active">
            <b>סננים מופעלים</b>
            {chips.map(([label, href]) => (
              <Link key={label} className="fchip" href={`/admin/orders${href}`} aria-label={`הסרת סינון ${label}`}>
                {label} <span aria-hidden="true">✕</span>
              </Link>
            ))}
            <Link className="tc-clear" href="/admin/orders" aria-label="ניקוי כל הסננים">
              ניקוי הכול
            </Link>
          </div>
        )}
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
      </section>
    </>
  );
}
