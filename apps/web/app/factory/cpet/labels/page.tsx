import Link from 'next/link';
import { db } from '@/lib/db';
import { stickerSettings, validIso } from '@/lib/admin-q';
import { fmtDate, isoOf, israelNow } from '@/lib/orders';
import { cpetNeed } from '@/lib/factory';
import { reserveCpetLabels } from '@/app/actions/factory';
import PrintButton from '@/components/PrintButton';
import Barcode from '@/components/Barcode';

/**
 * CPET labels: one small label per CPET unit, with a unique code SKU-YYMMDD-NNNN (dish, production date, number).
 * Numbers are reserved on the server when a batch is made, so two batches never repeat a code.
 * The label size follows the production sticker settings.
 */
export default async function CpetLabels({ searchParams }: { searchParams: Promise<{ d?: string; p?: string; b?: string }> }) {
  const sp = await searchParams;
  const day = validIso(sp.d);
  const prodIso = validIso(sp.p) || isoOf(israelNow());
  const s = await stickerSettings();
  if (!day) return <p className="empty-state">לא נבחר יום אספקה.</p>;
  const need = await cpetNeed(day);
  const scanned = await db.cpetUnit.groupBy({ by: ['productId'], where: { deliveryDate: new Date(`${day}T00:00:00Z`) }, _count: true });
  const have = new Map(scanned.map((r) => [r.productId, r._count]));
  const rows = [...need.values()].sort((a, b) => a.sku.localeCompare(b.sku)).map((r) => ({ ...r, left: Math.max(0, r.need - (have.get(r.productId) || 0)) }));

  // a batch to print: "sku:yymmdd:from:count,..." made by reserveCpetLabels
  const batch = (sp.b || '')
    .split(',')
    .map((x) => x.match(/^(\d{3}):(\d{6}):(\d{1,4}):(\d{1,4})$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .flatMap((m) => Array.from({ length: Math.min(Number(m[4]), 400) }, (_, i) => `${m[1]}-${m[2]}-${String(Number(m[3]) + i).padStart(4, '0')}`));
  const names = new Map(rows.map((r) => [r.sku, r.name]));
  const dmy = (yymmdd: string) => `${yymmdd.slice(4)}/${yymmdd.slice(2, 4)}/20${yymmdd.slice(0, 2)}`;

  return (
    <>
      <style>{`
        @media print {
          @page { size: ${s.w}mm ${s.h}mm; margin: 0; }
          html, body { background: #fff !important; }
          .adm-wrap { padding: 0 !important; max-width: none !important; margin: 0 !important; }
          .stk-sheet { display: block !important; gap: 0 !important; padding: 0 !important; background: none !important; }
          .stk { border: 0 !important; box-shadow: none !important; break-after: page; page-break-after: always; margin: 0 !important; }
          .stk:last-child { break-after: auto; page-break-after: auto; }
        }
        .stk { width: ${s.w}mm; height: ${s.h}mm; }
      `}</style>
      <div className="adm-bar no-print">
        <h1>מדבקות CPET · אספקה {fmtDate(day)}</h1>
        <Link className="btn-ghost sm" href={`/factory/cpet?d=${day}`}>
          חזרה לתחנה
        </Link>
        {batch.length > 0 && <PrintButton label={`הדפסת ${batch.length} מדבקות`} />}
      </div>
      <form action={reserveCpetLabels} className="card-box no-print" style={{ marginBottom: 14 }}>
        <input type="hidden" name="day" value={day} />
        <div className="inline-form" style={{ marginBottom: 10 }}>
          <label htmlFor="p">תאריך ייצור</label>
          <input id="p" name="prod" type="date" defaultValue={prodIso} />
        </div>
        <table className="adm-table">
          <thead>
            <tr>
              <th>מנה</th>
              <th>נדרש</th>
              <th>עוד לא נסרקו</th>
              <th>כמה מדבקות להדפיס</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.sku}>
                <td>
                  <small className="muted">{r.sku}</small> {r.name}
                </td>
                <td>{r.need}</td>
                <td>{r.left}</td>
                <td>
                  <input name={`n_${r.sku}`} type="number" min={0} max={400} defaultValue={r.left} dir="ltr" style={{ width: 90 }} aria-label={`מדבקות ל${r.name}`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">כל מדבקה מקבלת מספר חדש שלא חוזר. אם מדפיסים שוב, יוצאים מספרים חדשים; מדבקות ישנות שלא הודבקו פשוט לא נסרקות.</p>
        <button className="btn">הכנת מדבקות להדפסה</button>
      </form>
      {batch.length > 0 && (
        <div className="stk-sheet">
          {batch.map((code) => (
            <article className="stk" key={code} aria-label={code}>
              <div className="stk-top">
                <span>CPET</span>
                {s.bsd && <span>בס״ד</span>}
              </div>
              <div className="stk-site">{names.get(code.slice(0, 3)) || code.slice(0, 3)}</div>
              <div className="stk-foot" style={{ flex: 1 }}>
                <div className="stk-bcw">
                  <Barcode value={code} className="stk-bc" />
                  <span className="stk-bcn">{code}</span>
                </div>
              </div>
              <div className="stk-date">ייצור {dmy(code.slice(4, 10))}</div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
