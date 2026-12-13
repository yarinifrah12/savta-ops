import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { fmtDate, isoOf, nextStatus, orderNo, STATUS_HE } from '@/lib/orders';
import { closeOrder, orderAction } from '@/app/actions/admin';
import { dnReady } from '@/lib/factory';
import DnForm from '@/components/DnForm';

const ACT_HE: Record<string, string> = {
  created: 'ההזמנה נשלחה',
  advance: 'קידום סטטוס',
  reject: 'נדחתה',
  cancel_requested: 'הלקוח ביקש ביטול',
  dn: 'תעודת משלוח',
  cancel_ok: 'הביטול אושר',
  cancel_no: 'בקשת הביטול נדחתה',
  checked: 'בדיקת יציאה הושלמה',
  closed: 'התהליך נסגר',
};
const fmtTime = (d: Date) => new Intl.DateTimeFormat('he-IL', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Jerusalem' }).format(d);

export default async function AdminOrder({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { id } = await params;
  const { e, ok } = await searchParams;
  const o = await db.order.findUnique({
    where: { id },
    include: {
      customer: true,
      site: true,
      lines: { include: { product: true }, orderBy: { product: { sku: 'asc' } } },
      cartons: { select: { closedAt: true } },
      events: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!o) notFound();
  const actors = await db.user.findMany({ where: { id: { in: o.events.map((e) => e.actorId!).filter(Boolean) } }, select: { id: true, name: true } });
  const who = Object.fromEntries(actors.map((a) => [a.id, a.name]));
  const nx = nextStatus(o.status);
  const c = o.lines.reduce((s, l) => s + l.cartons, 0);
  const hidden = (
    <>
      <input type="hidden" name="orderId" value={o.id} />
    </>
  );
  return (
    <>
      <div className="adm-bar">
        <h1>הזמנה {orderNo(o.number)}</h1>
        <span className="status">{o.closedAt ? 'נסגרה' : STATUS_HE[o.status]}</span>
        <Link className="btn-ghost sm" href={`/admin?d=${isoOf(o.deliveryDate)}`}>
          להזמנות היום
        </Link>
        <Link className="btn-ghost sm" href={`/admin/orders/${o.id}/note`}>
          תעודת משלוח להדפסה
        </Link>
      </div>
      {o.cancelRequested && o.status !== 'CANCELLED' && (
        <form action={orderAction} className="cx-box">
          {hidden}
          <h2>הלקוח ביקש לבטל</h2>
          {o.cancelReason && <p>סיבה: {o.cancelReason}</p>}
          <div className="inline-form">
            <button className="btn" name="act" value="cancel_ok">
              אישור ביטול
            </button>
            <button className="btn-ghost" name="act" value="cancel_no">
              דחיית הבקשה
            </button>
          </div>
        </form>
      )}
      <div className="inline-form" style={{ margin: '12px 0 20px' }}>
        {o.status === 'READY_TO_SHIP' && o.lines.some((l) => l.checkedCartons < l.cartons) ? (
          <Link className="btn" href={`/check/${o.id}`}>
            לבדיקת יציאה ({o.lines.reduce((s, l) => s + l.checkedCartons, 0)}/{c})
          </Link>
        ) : (
          nx &&
          !o.cancelRequested && (
            <form action={orderAction}>
              {hidden}
              <button className="btn" name="act" value="advance" data-testid="approve-order">
                {o.status === 'PENDING_APPROVAL' ? 'אישור ההזמנה' : `העברה ל"${STATUS_HE[nx]}"`}
              </button>
            </form>
          )
        )}
        {o.status === 'PENDING_APPROVAL' && (
          <form action={orderAction} className="inline-form">
            {hidden}
            <label className="sr" htmlFor="rj">
              סיבת הדחייה
            </label>
            <input id="rj" name="reason" placeholder="סיבת הדחייה (לא חובה)" maxLength={300} />
            <button className="btn-ghost" name="act" value="reject">
              דחיית ההזמנה
            </button>
          </form>
        )}
      </div>
      {dnReady(o, o.cartons.filter((x) => x.closedAt).length, c) && (
        <DnForm orderId={o.id} value={o.dnNumbers} back="admin" msg={e?.startsWith('dn') ? e : ok === 'dn' ? 'ok' : undefined} />
      )}
      {o.closedAt ? (
        <div className="card-box" style={{ marginBottom: 14 }}>
          <dl className="kv">
            <dt>מספר חשבונית</dt>
            <dd dir="ltr" style={{ textAlign: 'right' }}>
              {o.invoiceNo}
            </dd>
            <dt>תעודות משלוח</dt>
            <dd dir="ltr" style={{ textAlign: 'right' }}>
              {o.dnNumbers}
            </dd>
          </dl>
        </div>
      ) : (
        ['PACKED', 'IN_TRANSIT', 'DELIVERED'].includes(o.status) && (
          <form action={closeOrder} className="card-box inline-form" style={{ marginBottom: 14 }}>
            {hidden}
            <strong>סגירת התהליך</strong>
            <div className="fld">
              <label htmlFor="inv">מספר חשבונית</label>
              <input id="inv" name="invoiceNo" required maxLength={30} dir="ltr" />
            </div>
            <div className="fld">
              <label htmlFor="dns">מספרי תעודות משלוח</label>
              <input id="dns" name="dnNumbers" required maxLength={200} dir="ltr" defaultValue={o.dnNumbers || ''} placeholder="למשל 5012, 5013" />
            </div>
            <button className="btn" data-testid="close-order">
              סגירה
            </button>
            {e === 'close' && <p className="form-msg err">צריך למלא מספר חשבונית ולפחות מספר תעודת משלוח אחד.</p>}
          </form>
        )
      )}
      <div className="card-box">
        <dl className="kv">
          <dt>לקוח</dt>
          <dd>{o.customer.name}</dd>
          <dt>כתובת</dt>
          <dd>
            {o.site.name}, {o.site.address}, {o.site.city}
            {o.site.note ? ` · ${o.site.note}` : ''}
          </dd>
          <dt>אספקה</dt>
          <dd>
            {fmtDate(o.deliveryDate)} · <span dir="ltr">{o.deliveryWindow}</span>
          </dd>
          <dt>איש קשר</dt>
          <dd>
            {o.contactName} · <span dir="ltr">{o.contactPhone}</span> · <span dir="ltr">{o.contactEmail}</span>
          </dd>
          {o.note && (
            <>
              <dt>הערה</dt>
              <dd>{o.note}</dd>
            </>
          )}
        </dl>
      </div>
      <h2>מנות</h2>
      <table className="adm-table">
        <thead>
          <tr>
            <th>מק״ט</th>
            <th>מנה</th>
            <th>קרטונים</th>
            <th>חמגשיות</th>
            <th>כ־ק״ג</th>
            <th>נבדקו ביציאה</th>
          </tr>
        </thead>
        <tbody>
          {o.lines.map((l) => (
            <tr key={l.id}>
              <td>{l.product.sku}</td>
              <td>{l.product.name}</td>
              <td>{l.cartons}</td>
              <td>{l.cartons * 4}</td>
              <td>{(l.cartons * 4 * Number(l.product.trayKg)).toLocaleString('he-IL')}</td>
              <td>
                {l.checkedCartons}/{l.cartons}
              </td>
            </tr>
          ))}
          <tr>
            <td />
            <td>
              <b>סה״כ</b>
            </td>
            <td>
              <b>{c}</b>
            </td>
            <td>
              <b>{c * 4}</b>
            </td>
            <td>
              <b>{o.lines.reduce((s, l) => s + l.cartons * 4 * Number(l.product.trayKg), 0).toLocaleString('he-IL')}</b>
            </td>
            <td>
              <b>
                {o.lines.reduce((s, l) => s + l.checkedCartons, 0)}/{c}
              </b>
            </td>
          </tr>
        </tbody>
      </table>
      <h2>היסטוריה</h2>
      <ul>
        {o.events.map((e) => (
          <li key={e.id}>
            {fmtTime(e.createdAt)} · {ACT_HE[e.action] || e.action}
            {e.detail ? `: ${e.detail}` : ''} {e.actorId ? `· ${who[e.actorId] || ''}` : ''}
          </li>
        ))}
      </ul>
    </>
  );
}
