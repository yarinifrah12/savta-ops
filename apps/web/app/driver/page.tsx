import { db } from '@/lib/db';
import { fmtDate, orderNo } from '@/lib/orders';
import { driverDepart } from '@/app/actions/driver';

export default async function DriverPage({ searchParams }: { searchParams: Promise<{ ok?: string; m?: string }> }) {
  const sp = await searchParams;
  const [ready, onRoad] = await Promise.all([
    db.order.findMany({
      where: { status: 'PACKED' },
      orderBy: [{ deliveryDate: 'asc' }, { deliveryWindow: 'asc' }, { number: 'asc' }],
      include: { customer: true, site: true, lines: true },
    }),
    db.order.findMany({
      where: { status: 'IN_TRANSIT' },
      orderBy: [{ deliveryDate: 'asc' }, { number: 'asc' }],
      take: 30,
      include: { customer: true, site: true },
    }),
  ]);
  return (
    <>
      <h1>הזמנות שנארזו</h1>
      {sp.ok && (
        <p className="form-msg" role="status">
          סומן &quot;בדרך&quot;. הלקוח קיבל עדכון.
        </p>
      )}
      {sp.m === 'gone' && (
        <p className="form-msg err" role="alert">
          ההזמנה כבר עודכנה או שאינה במצב &quot;נארזה&quot;.
        </p>
      )}
      {ready.length === 0 ? (
        <p className="empty-state">אין כרגע הזמנות שמחכות ליציאה.</p>
      ) : (
        <ul className="drv-list">
          {ready.map((o) => (
            <li key={o.id} className="drv-card">
              <div className="drv-top">
                <b>{o.customer.name}</b>
                <span className="muted">{orderNo(o.number)}</span>
              </div>
              {o.dnNumbers && (
                <div>
                  תעודת משלוח: <b dir="ltr">{o.dnNumbers}</b>
                </div>
              )}
              <div className="drv-addr">
                {o.site.name} · {o.site.address}
                {o.site.city ? `, ${o.site.city}` : ''}
              </div>
              <div className="muted">
                אספקה {fmtDate(o.deliveryDate)} · <span dir="ltr">{o.deliveryWindow}</span> · {o.lines.reduce((s, l) => s + l.cartons, 0)} קרטונים
              </div>
              <div className="muted">
                איש קשר: {o.contactName} ·{' '}
                <a href={`tel:${o.contactPhone}`} dir="ltr">
                  {o.contactPhone}
                </a>
              </div>
              <form action={driverDepart}>
                <input type="hidden" name="orderId" value={o.id} />
                <button className="btn drv-go">יצאתי לדרך</button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {onRoad.length > 0 && (
        <section style={{ marginTop: 24 }}>
          <h2>בדרך</h2>
          <ul className="drv-list">
            {onRoad.map((o) => (
              <li key={o.id} className="drv-card done">
                <div className="drv-top">
                  <b>{o.customer.name}</b>
                  <span className="status s-info">בדרך</span>
                </div>
                <div className="drv-addr">
                  {o.site.name} · {o.site.address}
                  {o.site.city ? `, ${o.site.city}` : ''}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
