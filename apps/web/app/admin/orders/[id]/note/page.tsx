import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { fmtDate, orderNo } from '@/lib/orders';
import PrintButton from '@/components/PrintButton';

/** Printable delivery note for one order. Weights here are estimates; the real weight is written at packing. */
export default async function DeliveryNote({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const o = await db.order.findUnique({
    where: { id },
    include: { customer: true, site: true, lines: { include: { product: true }, orderBy: { product: { sku: 'asc' } } } },
  });
  if (!o) notFound();
  const c = o.lines.reduce((s, l) => s + l.cartons, 0);
  const yc = o.customer.yochananofCodes;
  return (
    <article className="card-box dn-doc">
      <div className="adm-bar no-print">
        <PrintButton />
      </div>
      <header className="adm-bar" style={{ justifyContent: 'space-between' }}>
        <div>
          <img src="/logo.png" alt="" width={60} height={78} />
          <h1 style={{ margin: 0 }}>תעודת משלוח</h1>
          <p className="muted">להזמנה {orderNo(o.number)}</p>
        </div>
        <dl className="kv">
          <dt>לקוח</dt>
          <dd>{o.customer.name}</dd>
          <dt>יעד</dt>
          <dd>
            {o.site.name}, {o.site.address}, {o.site.city}
          </dd>
          <dt>אספקה</dt>
          <dd>
            {fmtDate(o.deliveryDate)} · <span dir="ltr">{o.deliveryWindow}</span>
          </dd>
          <dt>איש קשר</dt>
          <dd>
            {o.contactName} · <span dir="ltr">{o.contactPhone}</span>
          </dd>
        </dl>
      </header>
      <table className="adm-table">
        <thead>
          <tr>
            <th>מק״ט</th>
            {yc && <th>קוד יוחננוף</th>}
            <th>מוצר</th>
            <th>קרטונים</th>
            <th>משקל בפועל (ק״ג)</th>
          </tr>
        </thead>
        <tbody>
          {o.lines.map((l) => (
            <tr key={l.id}>
              <td>{l.product.sku}</td>
              {yc && <td dir="ltr" style={{ textAlign: 'right' }}>{l.product.yochananofCode || '—'}</td>}
              <td>{l.product.name}</td>
              <td>{l.cartons}</td>
              <td style={{ minWidth: 120 }} />
            </tr>
          ))}
          <tr>
            <td />
            {yc && <td />}
            <td>
              <b>סה״כ</b>
            </td>
            <td>
              <b>{c}</b>
            </td>
            <td />
          </tr>
        </tbody>
      </table>
      <p className="muted">משקל הערכה: כ־{c * 8} ק״ג. המשקל בפועל נרשם באריזה.</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginTop: 40 }}>
        <p>שם המקבל: ____________________</p>
        <p>חתימה: ____________________</p>
      </div>
    </article>
  );
}
