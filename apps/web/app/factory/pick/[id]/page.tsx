import Link from 'next/link';
import { notFound } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { fmtDate, isoOf, orderNo, STATUS_HE } from '@/lib/orders';
import { cartonCode, CPET_PER_CARTON, ddmmyyyy, dnReady, PICK_STATUSES } from '@/lib/factory';
import DnForm from '@/components/DnForm';
import { breakCartonAction, pickScanAction } from '@/app/actions/factory';
import ScanBox from '@/components/ScanBox';
import UndoForm from '../../cpet/UndoForm';

const kg = (n: unknown) => (n == null ? '—' : Number(n).toLocaleString('he-IL', { maximumFractionDigits: 3 }));
const SRC: Record<string, string> = { actual: 'נשקל', target: 'לפי משקל יעד', mixed: 'חלקי' };

/** Picking one order: scan CPET units into cartons of 4. Shows the open carton, every closed carton and its label. */
export default async function PickOrder({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const me = await currentUser();
  const o = await db.order.findUnique({
    where: { id },
    include: {
      site: true,
      customer: true,
      lines: { include: { product: true }, orderBy: { product: { sku: 'asc' } } },
      cartons: { include: { product: true, units: { select: { code: true } } }, orderBy: [{ n: 'asc' }, { createdAt: 'asc' }] },
    },
  });
  if (!o) notFound();
  const total = o.lines.reduce((s, l) => s + l.cartons, 0);
  const closed = o.cartons.filter((c) => c.closedAt);
  const open = o.cartons.find((c) => !c.closedAt);
  const can = PICK_STATUSES.includes(o.status) && !o.cancelRequested;
  const isStaff = me && me.role !== 'CHECKER';

  // free scanned units per dish for this delivery day, to warn early when the CPET station is behind
  const free = await db.cpetUnit.groupBy({
    by: ['productId'],
    where: { deliveryDate: o.deliveryDate, cartonId: null, productId: { in: o.lines.map((l) => l.productId) } },
    _count: true,
  });
  const freeBy = new Map(free.map((r) => [r.productId, r._count]));
  const alerts: string[] = [];
  for (const l of o.lines) {
    const done = closed.filter((c) => c.productId === l.productId).length;
    const inOpen = open?.productId === l.productId ? open.units.length : 0;
    const needUnits = (l.cartons - done) * CPET_PER_CARTON - inOpen;
    const f = freeBy.get(l.productId) || 0;
    if (needUnits > 0 && f < needUnits)
      alerts.push(`חסרות ${needUnits - f} יחידות CPET סרוקות של ${l.product.name} (יש ${f}, צריך ${needUnits}). קודם סורקים אותן בתחנת ה־CPET.`);
  }

  return (
    <>
      <div className="adm-bar">
        <h1>
          ליקוט {orderNo(o.number)} · {o.site.name}
        </h1>
        <span className="status">{STATUS_HE[o.status]}</span>
        <Link className="btn-ghost sm" href={`/factory/pick?d=${isoOf(o.deliveryDate)}`}>
          לכל ההזמנות
        </Link>
      </div>
      <p className="muted">
        {o.customer.name} · {o.site.address}, {o.site.city} · אספקה {fmtDate(o.deliveryDate)}
      </p>
      <div className="kpis" style={{ marginBottom: 14 }}>
        <div className="kpi">
          <span>קרטונים בהזמנה</span>
          <b>{total}</b>
          <small>{total * CPET_PER_CARTON} CPET</small>
        </div>
        <div className={`kpi${closed.length < total ? ' attn' : ''}`}>
          <span>נסגרו</span>
          <b>
            {closed.length}/{total}
          </b>
          <small>{closed.length < total ? `חסרים ${total - closed.length}` : 'הליקוט הושלם'}</small>
        </div>
        <div className="kpi">
          <span>קרטון פתוח</span>
          <b>{open ? `${open.units.length}/${CPET_PER_CARTON}` : '—'}</b>
          <small>{open ? `${open.product.name} · ייצור ${ddmmyyyy(open.prodDate)}` : 'הסריקה הבאה פותחת קרטון'}</small>
        </div>
      </div>
      {dnReady(o, closed.length, total) ? (
        <DnForm orderId={o.id} value={o.dnNumbers} back="pick" msg={sp.e || (sp.ok === 'dn' ? 'ok' : undefined)} />
      ) : o.dnNumbers ? (
        <p className="muted">
          מס׳ תעודת משלוח: <b dir="ltr">{o.dnNumbers}</b>
        </p>
      ) : null}
      {alerts.map((a) => (
        <p key={a} className="form-msg err" role="status">
          {a}
        </p>
      ))}
      {can ? (
        <ScanBox action={pickScanAction} hidden={{ orderId: o.id }} label="ברקוד CPET" placeholder="003-261109-0001" onCarton={`/factory/label/`} />
      ) : (
        <p className="hint">{o.cancelRequested ? 'יש בקשת ביטול על ההזמנה. הליקוט נעצר עד החלטת מנהל.' : 'אפשר ללקט רק הזמנה מאושרת.'}</p>
      )}
      <p className="hint">נחסם: מנה אחרת מהקרטון הפתוח, תאריך ייצור אחר, CPET שלא נסרק בתחנה, CPET שכבר בקרטון, וחריגה מההזמנה. כל שגיאה משמיעה צליל.</p>

      <h2 className="sec-h">לפי מנה</h2>
      <table className="adm-table chk-table">
        <thead>
          <tr>
            <th>מנה</th>
            <th>קרטונים</th>
            <th>CPET</th>
            <th>נסגרו</th>
          </tr>
        </thead>
        <tbody>
          {o.lines.map((l) => {
            const d = closed.filter((c) => c.productId === l.productId).length;
            return (
              <tr key={l.id} className={d >= l.cartons ? 'chk-done' : ''}>
                <td>
                  <small className="muted">{l.product.sku}</small> {l.product.name}
                </td>
                <td>
                  <b className="chk-big">{l.cartons}</b>
                </td>
                <td>
                  <b className="chk-big">{l.cartons * CPET_PER_CARTON}</b>
                </td>
                <td>
                  <b>
                    {d}/{l.cartons}
                  </b>{' '}
                  {d >= l.cartons && '✓'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h2 className="sec-h">קרטונים</h2>
      {o.cartons.length === 0 ? (
        <p className="empty-state">עוד לא נסגרו קרטונים.</p>
      ) : (
        <div className="table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>קרטון</th>
                <th>מנה</th>
                <th>ייצור</th>
                <th>משקל (ק״ג)</th>
                <th>מדבקה</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {o.cartons.map((c) => (
                <tr key={c.id}>
                  <td>
                    {c.closedAt ? (
                      <>
                        <b>
                          {c.n}/{total}
                        </b>{' '}
                        <small className="mono" dir="ltr">
                          {cartonCode(c.seq)}
                        </small>
                      </>
                    ) : (
                      <span className="muted">פתוח · {c.units.length}/4</span>
                    )}
                  </td>
                  <td>{c.product.name}</td>
                  <td>{ddmmyyyy(c.prodDate)}</td>
                  <td>
                    {kg(c.weightKg)} {c.weightSrc && <small className="muted">{SRC[c.weightSrc]}</small>}
                  </td>
                  <td>
                    {c.closedAt &&
                      (c.prints ? (
                        <>
                          <small>הודפסה{c.prints > 1 ? ` (${c.prints} פעמים)` : ''}</small>{' '}
                          <Link className="btn-ghost sm" href={`/factory/label/${c.id}?again=1`}>
                            הדפסה חוזרת
                          </Link>
                        </>
                      ) : (
                        <Link className="btn sm" href={`/factory/label/${c.id}`}>
                          ממתינה להדפסה
                        </Link>
                      ))}
                  </td>
                  <td>
                    {isStaff && can && !c.checkedAt && (
                      <UndoForm action={breakCartonAction} code={c.id} field="cartonId" label="פירוק" confirm="פירוק הקרטון" />
                    )}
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
