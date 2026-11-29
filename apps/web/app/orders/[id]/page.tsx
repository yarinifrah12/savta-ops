import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireCustomer } from '@/lib/auth';
import { db } from '@/lib/db';
import { CANCEL_DAYS, canRequestCancel, customerStage, fmtDate, orderNo, STATUS_HE } from '@/lib/orders';
import { requestCancel } from '@/app/actions/shop';
import CustomerShell from '@/components/CustomerShell';
import Tracker from '@/components/Tracker';

export const dynamic = 'force-dynamic';

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const u = await requireCustomer();
  const { id } = await params;
  const { new: isNew } = await searchParams;
  // a customer can only ever load orders of their own business
  const o = await db.order.findFirst({
    where: { id, customerId: u.customerId },
    include: { lines: { include: { product: true } }, site: true },
  });
  if (!o) notFound();
  const c = o.lines.reduce((s, l) => s + l.cartons, 0);
  return (
    <CustomerShell userId={u.id} customerName={u.customer?.name || u.name} active="orders">
      <main id="main" className="page">
        {isNew && (
          <section className="confirm" aria-labelledby="ct">
            <div>
              <h1 id="ct">ההזמנה נשלחה</h1>
              <p className="lede">
                מספר הזמנה <b>{orderNo(o.number)}</b>. נעדכן כשהיא תאושר.
              </p>
            </div>
          </section>
        )}
        {!isNew && <h1>הזמנה {orderNo(o.number)}</h1>}
        <p>
          סטטוס: <b>{o.cancelRequested && o.status !== 'CANCELLED' ? 'בקשת ביטול ממתינה לאישור' : STATUS_HE[o.status]}</b>
        </p>
        {o.status !== 'CANCELLED' && o.status !== 'REJECTED' && <Tracker stage={customerStage(o.status)} />}
        <dl className="kv od-kv">
          <dt>כתובת</dt>
          <dd>
            <b>{o.site.name}</b>
            <br />
            {o.site.address}, {o.site.city}
          </dd>
          <dt>מועד</dt>
          <dd>
            {fmtDate(o.deliveryDate)} · <span dir="ltr">{o.deliveryWindow}</span>
          </dd>
          <dt>איש קשר</dt>
          <dd>
            {o.contactName}
            <br />
            <span dir="ltr">{o.contactPhone}</span>
            <br />
            <span dir="ltr">{o.contactEmail}</span>
          </dd>
          {o.note && (
            <>
              <dt>הערה</dt>
              <dd>{o.note}</dd>
            </>
          )}
          <dt>מנות</dt>
          <dd>
            {o.lines.map((l) => (
              <div key={l.id}>
                {l.product.name} × {l.cartons}
              </div>
            ))}
          </dd>
          <dt>סה״כ</dt>
          <dd>
            {c} קרטונים · {c * 4} חמגשיות · כ־{c * 8} ק״ג
          </dd>
        </dl>
        {o.cancelRequested && o.status !== 'CANCELLED' && (
          <p className="cx-note info" role="status">
            <b>בקשת ביטול נשלחה וממתינה לאישור.</b> עד שנאשר, ההזמנה לא בוטלה וממשיכה כרגיל.
          </p>
        )}
        {canRequestCancel(o) && (
          <details className="cx-box">
            <summary>ביטול הזמנה</summary>
            <form action={requestCancel} className="stack">
            <p>אפשר לבקש ביטול עד {CANCEL_DAYS} ימים לפני האספקה. הביטול נכנס לתוקף רק אחרי שנאשר אותו.</p>
            <input type="hidden" name="orderId" value={o.id} />
            <label className="fld">
              <span>סיבת הביטול (לא חובה)</span>
              <textarea name="reason" rows={2} maxLength={300} />
            </label>
            <button className="btn danger">שליחת בקשת ביטול</button>
            </form>
          </details>
        )}
        <p>
          <Link href="/orders">לכל ההזמנות</Link>
        </p>
      </main>
    </CustomerShell>
  );
}
