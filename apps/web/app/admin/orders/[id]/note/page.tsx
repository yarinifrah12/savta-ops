import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { fmtDate, orderNo } from '@/lib/orders';
import PrintButton from '@/components/PrintButton';
import { cartonCode, ddmmyyyy } from '@/lib/factory';

/**
 * Printable delivery note for one order (owner, 2026-11-09: one note per order, built from the cartons actually
 * picked). When cartons were picked, quantities and weights come from them; otherwise the weight column is left
 * to be filled in by hand. The note number itself comes from the factory's accounting system (owner, 2026-12-09).
 */
export default async function DeliveryNote({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const o = await db.order.findUnique({
    where: { id },
    include: {
      customer: true,
      site: true,
      lines: { include: { product: true }, orderBy: { product: { sku: 'asc' } } },
      cartons: { where: { closedAt: { not: null } }, include: { product: true }, orderBy: { n: 'asc' } },
    },
  });
  if (!o) notFound();
  const c = o.lines.reduce((s, l) => s + l.cartons, 0);
  const yc = o.customer.yochananofCodes;
  const picked = o.cartons.length > 0;
  const by = new Map<string, { n: number; kg: number }>();
  for (const ct of o.cartons) {
    const r = by.get(ct.productId) || { n: 0, kg: 0 };
    r.n += 1;
    r.kg += Number(ct.weightKg || 0);
    by.set(ct.productId, r);
  }
  const kgAll = o.cartons.reduce((s, ct) => s + Number(ct.weightKg || 0), 0);
  const kgTxt = (n: number) => n.toLocaleString('he-IL', { maximumFractionDigits: 3 });
  return (
    <article className="card-box dn-doc">
      <div className="adm-bar no-print">
        <PrintButton />
      </div>
      <header className="adm-bar" style={{ justifyContent: 'space-between' }}>
        <div>
          <img src="/logo.png" alt="" width={60} height={78} />
          <h1 style={{ margin: 0 }}>תעודת משלוח</h1>
          <p className="muted">
            להזמנה {orderNo(o.number)}
            {o.dnNumbers ? ` · מס׳ תעודה ${o.dnNumbers}` : ''}
          </p>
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
            <th>הוזמנו</th>
            {picked && <th>סופקו</th>}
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
              {picked && <td>{by.get(l.productId)?.n || 0}</td>}
              <td style={{ minWidth: 120 }}>{picked ? kgTxt(by.get(l.productId)?.kg || 0) : ''}</td>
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
            {picked && (
              <td>
                <b>{o.cartons.length}</b>
              </td>
            )}
            <td>{picked && <b>{kgTxt(kgAll)}</b>}</td>
          </tr>
        </tbody>
      </table>
      {picked ? (
        <>
          {o.cartons.length < c && (
            <p className="form-msg err">
              משלוח חלקי: סופקו {o.cartons.length} מתוך {c} קרטונים.
            </p>
          )}
          <h2 className="sec-h">פירוט קרטונים</h2>
          <table className="adm-table">
            <thead>
              <tr>
                <th>קרטון</th>
                <th>ברקוד</th>
                <th>מוצר</th>
                <th>תאריך ייצור</th>
                <th>משקל (ק״ג)</th>
              </tr>
            </thead>
            <tbody>
              {o.cartons.map((ct) => (
                <tr key={ct.id}>
                  <td>
                    {ct.n} מתוך {c}
                  </td>
                  <td dir="ltr" style={{ textAlign: 'right' }}>
                    {cartonCode(ct.seq)}
                  </td>
                  <td>{ct.product.name}</td>
                  <td>{ddmmyyyy(ct.prodDate)}</td>
                  <td>{kgTxt(Number(ct.weightKg || 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p className="muted">משקל הערכה: כ־{c * 8} ק״ג. המשקל בפועל נרשם באריזה.</p>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginTop: 40 }}>
        <p>שם המקבל: ____________________</p>
        <p>חתימה: ____________________</p>
      </div>
    </article>
  );
}
