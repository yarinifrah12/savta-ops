import AutoSubmit from '@/components/AutoSubmit';
import Link from 'next/link';
import { currentUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { orderDays, validIso } from '@/lib/admin-q';
import { fmtDate } from '@/lib/orders';
import { cpetNeed } from '@/lib/factory';
import { cpetScanAction, cpetUndoAction } from '@/app/actions/factory';
import ScanBox from '@/components/ScanBox';
import UndoForm from './UndoForm';

/**
 * CPET half-gastronorm station (owner, 2026-11-09): every CPET unit is scanned exactly once. The count adds up per
 * dish over all orders of the delivery day. No manual marking: only a valid scan counts.
 */
export default async function CpetStation({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const sp = await searchParams;
  const me = await currentUser();
  const days = await orderDays();
  const day = validIso(sp.d) || days[0];
  const need = day ? await cpetNeed(day) : new Map();
  const units = day
    ? await db.cpetUnit.findMany({
        where: { deliveryDate: new Date(`${day}T00:00:00Z`) },
        include: { product: { select: { name: true } } },
        orderBy: { scannedAt: 'desc' },
      })
    : [];
  const have = new Map<string, number>();
  for (const u of units) have.set(u.productId, (have.get(u.productId) || 0) + 1);
  const rows = [...need.values()].sort((a, b) => a.sku.localeCompare(b.sku));
  const total = rows.reduce((s, r) => s + r.need, 0);
  const done = rows.reduce((s, r) => s + Math.min(r.need, have.get(r.productId) || 0), 0);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const isStaff = me && me.role !== 'CHECKER';
  const first = units.at(-1)?.scannedAt;
  const last = units[0]?.scannedAt;
  const mins = first && last && done ? Math.max(1, (last.getTime() - first.getTime()) / 60000) : 0;

  return (
    <>
      <div className="adm-bar">
        <h1>תחנת CPET</h1>
        <form method="get" className="inline-form">
          <label htmlFor="d">אספקה</label>
          <select id="d" name="d" defaultValue={day}>
            {days.map((x) => (
              <option key={x} value={x}>
                {fmtDate(x)}
              </option>
            ))}
          </select>
          <AutoSubmit />
        </form>
        {day && (
          <Link className="btn-ghost sm" href={`/factory/cpet/labels?d=${day}`}>
            הדפסת מדבקות CPET
          </Link>
        )}
      </div>
      <p className="muted">כל יחידת CPET נסרקת פעם אחת. הכמות מצטברת לכל מנה, מכל ההזמנות המאושרות של יום האספקה.</p>
      {!day || rows.length === 0 ? (
        <p className="empty-state">אין הזמנות מאושרות ליום הזה.</p>
      ) : (
        <>
          <div className="prog" aria-label="התקדמות">
            <span>
              נסרקו {done} מתוך {total} יחידות · {pct}%{mins ? ` · ${Math.round((done / mins) * 60)} CPET לשעה` : ''}
            </span>
            <span className="track">
              <span className="fill" style={{ width: `${pct}%` }} />
            </span>
          </div>
          <ScanBox action={cpetScanAction} hidden={{ day }} label="ברקוד CPET" placeholder="003-261109-0001" weight />
          <p className="hint">סריקה כפולה, מנה שלא נדרשת ליום, או יחידה עודפת נחסמות עם צליל שגיאה. בלי משקל, היחידה נספרת לפי משקל היעד של המנה.</p>
          <div className="two" style={{ marginTop: 14 }}>
            <section className="box">
              <div className="box-head">
                <h2>התקדמות לפי מנה</h2>
                <span>{rows.length} מנות</span>
              </div>
              <div className="table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>מנה</th>
                      <th>נדרש</th>
                      <th>נסרקו</th>
                      <th>נותרו</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const h = have.get(r.productId) || 0;
                      return (
                        <tr key={r.productId} className={h >= r.need ? 'chk-done' : ''}>
                          <td>
                            <small className="muted">{r.sku}</small> {r.name}
                          </td>
                          <td>{r.need}</td>
                          <td>
                            <b>{h}</b>
                          </td>
                          <td>{h >= r.need ? '✓' : r.need - h}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="box">
              <div className="box-head">
                <h2>סריקות אחרונות</h2>
                <span>{units.length} יחידות</span>
              </div>
              <div className="table-wrap scroll-list">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>ברקוד</th>
                      <th>מנה</th>
                      <th>שעה</th>
                      <th>משקל</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {units.slice(0, 60).map((u) => (
                      <tr key={u.id}>
                        <td dir="ltr" className="mono">
                          {u.code}
                        </td>
                        <td>{u.product.name}</td>
                        <td>{u.scannedAt.toLocaleTimeString('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' })}</td>
                        <td>{u.weightKg == null ? <small className="muted">יעד</small> : Number(u.weightKg).toLocaleString('he-IL')}</td>
                        <td>{u.cartonId ? <small className="muted">בקרטון</small> : isStaff ? <UndoForm action={cpetUndoAction} code={u.code} /> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
