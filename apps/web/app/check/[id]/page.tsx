import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { fmtDate, isoOf, orderNo, STATUS_HE } from '@/lib/orders';
import { finishCheck, scanCode, tickLine } from '@/app/actions/check';

const MSG: Record<string, [string, boolean]> = {
  full: ['כל הקרטונים של המנה הזו כבר סומנו.', true],
  dupcarton: ['הקרטון הזה כבר נסרק.', true],
  nomatch: ['הברקוד לא שייך להזמנה הזו.', true],
  ambiguous: ['הקוד מתאים לכמה מנות בהזמנה. לסמן ידנית ב־✓.', true],
  locked: ['אפשר לבדוק רק הזמנות בייצור או מוכנות למשלוח.', true],
  notdone: ['עדיין לא כל הקרטונים סומנו.', true],
};

export default async function CheckOrder({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  const { id } = await params;
  const { m } = await searchParams;
  const o = await db.order.findUnique({
    where: { id },
    include: { site: true, customer: true, lines: { include: { product: true }, orderBy: { product: { sku: 'asc' } } } },
  });
  if (!o) notFound();
  const total = o.lines.reduce((s, l) => s + l.cartons, 0);
  const done = o.lines.reduce((s, l) => s + l.checkedCartons, 0);
  const editable = ['IN_PRODUCTION', 'READY_TO_SHIP'].includes(o.status) && !o.cancelRequested;
  const okSku = m?.startsWith('ok-') ? m.slice(3) : null;
  const msg = okSku ? [`נסרק: ${o.lines.find((l) => l.product.sku === okSku)?.product.name || okSku}`, false] : m ? MSG[m] : null;
  return (
    <>
      <div className="adm-bar">
        <h1>
          {orderNo(o.number)} · {o.site.name}
        </h1>
        <span className="status">{STATUS_HE[o.status]}</span>
        <Link className="btn-ghost sm" href={`/check?d=${isoOf(o.deliveryDate)}`}>
          לכל ההזמנות
        </Link>
      </div>
      <p className="muted">
        {o.customer.name} · {o.site.address}, {o.site.city} · אספקה {fmtDate(o.deliveryDate)}
      </p>
      {msg && (
        <p className={`form-msg ${msg[1] ? 'err' : ''}`} role="status">
          {msg[0]}
        </p>
      )}
      <div className="kpis" style={{ marginBottom: 14 }}>
        <div className="kpi">
          <span>קרטונים בהזמנה</span>
          <b>{total}</b>
          <small>{o.lines.length} מנות</small>
        </div>
        <div className="kpi">
          <span>CPET בהזמנה</span>
          <b>{total * 4}</b>
          <small>4 CPET בכל קרטון</small>
        </div>
        <div className={`kpi${done < total ? ' attn' : ''}`}>
          <span>נבדקו</span>
          <b>
            {done}/{total}
          </b>
          <small>{done < total ? `חסרים ${total - done} קרטונים` : 'הכול נבדק'}</small>
        </div>
      </div>
      {editable && (
        <form action={scanCode} className="card-box inline-form" style={{ marginBottom: 14 }}>
          <input type="hidden" name="orderId" value={o.id} />
          <div className="fld">
            <label htmlFor="scan">סריקת ברקוד</label>
            <input key={Date.now()} id="scan" name="code" autoFocus autoComplete="off" inputMode="numeric" dir="ltr" data-testid="scan-input" placeholder="לסרוק את מדבקת הקרטון" />
          </div>
          <button className="btn-ghost sm">הוספה</button>
        </form>
      )}
      <table className="adm-table chk-table">
        <thead>
          <tr>
            <th>מנה</th>
            <th>קרטונים</th>
            <th>CPET</th>
            <th>נבדקו</th>
            <th>סימון</th>
          </tr>
        </thead>
        <tbody>
          {o.lines.map((l) => {
            const full = l.checkedCartons >= l.cartons;
            return (
              <tr key={l.id} className={full ? 'chk-done' : ''}>
                <td>
                  <small className="muted">{l.product.sku}</small> {l.product.name}
                </td>
                <td>
                  <b className="chk-big">{l.cartons}</b>
                </td>
                <td>
                  <b className="chk-big">{l.cartons * 4}</b>
                </td>
                <td>
                  <b>
                    {l.checkedCartons}/{l.cartons}
                  </b>{' '}
                  {full && <span aria-label="הושלם">✓</span>}
                </td>
                <td>
                  {editable && (
                    <form action={tickLine} className="inline-form">
                      <input type="hidden" name="orderId" value={o.id} />
                      <input type="hidden" name="lineId" value={l.id} />
                      <button className="btn sm" name="dir" value="up" disabled={full} aria-label={`סימון קרטון ${l.product.name}`} data-testid="tick">
                        ✓ קרטון
                      </button>
                      <button className="btn-ghost sm" name="dir" value="down" disabled={l.checkedCartons === 0} aria-label={`ביטול סימון ${l.product.name}`}>
                        ביטול
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p>
        <b>
          סה״כ נבדקו {done} מתוך {total} קרטונים ({total * 4} CPET)
        </b>
      </p>
      {o.status === 'READY_TO_SHIP' && (
        <form action={finishCheck}>
          <input type="hidden" name="orderId" value={o.id} />
          <button className="btn" disabled={done < total} data-testid="finish-check">
            {done < total ? `חסרים ${total - done} קרטונים` : 'הכול נבדק: יציאה לדרך'}
          </button>
        </form>
      )}
      {o.status === 'IN_PRODUCTION' && <p className="hint">אפשר כבר לסמן. היציאה לדרך תיפתח כשההזמנה תהיה "מוכנה למשלוח".</p>}
    </>
  );
}
