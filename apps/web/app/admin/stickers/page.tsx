import { currentUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { orderDays, stickerSettings, validIso } from '@/lib/admin-q';
import { fmtDate, isoOf, israelNow } from '@/lib/orders';
import { saveStickerSettings } from '@/app/actions/admin';
import PrintButton from '@/components/PrintButton';
import Barcode from '@/components/Barcode';

/**
 * Production stickers (owner, 2026-12-03): one small label per dish per delivery site, for a label printer.
 * Each label prints on its own label (page size = label size), never several on an A4 sheet.
 * Content follows the stickers the factory already uses: a small top line, the site name large,
 * the dish in a box with the quantity, and the date underneath.
 */
const LIVE = ['APPROVED', 'IN_PRODUCTION', 'READY_TO_SHIP'];
const dmy = (iso: string) => iso.split('-').reverse().join('/');
/** Internal barcode (provisional until the owner confirms a format): dish SKU + production date, e.g. 012-261203. */
const internalCode = (sku: string, iso: string) => `${sku}-${iso.slice(2).replace(/-/g, '')}`;

export default async function Stickers({ searchParams }: { searchParams: Promise<{ d?: string; p?: string; dish?: string }> }) {
  const sp = await searchParams;
  const me = await currentUser();
  const [days, s] = await Promise.all([orderDays(), stickerSettings()]);
  const day = validIso(sp.d) || days[0];
  const prodDate = validIso(sp.p) || isoOf(israelNow());
  const lines = day
    ? await db.orderLine.findMany({
        where: { order: { deliveryDate: new Date(`${day}T00:00:00Z`), status: { in: LIVE } }, ...(sp.dish ? { productId: sp.dish } : {}) },
        include: { product: true, order: { include: { site: true, customer: true } } },
      })
    : [];
  const pending = day ? await db.order.count({ where: { deliveryDate: new Date(`${day}T00:00:00Z`), status: 'PENDING_APPROVAL' } }) : 0;
  // printed grouped by dish, like the production line works: all labels of one dish together
  lines.sort((a, b) => a.product.sku.localeCompare(b.product.sku) || a.order.site.name.localeCompare(b.order.site.name, 'he'));
  const dishes = [...new Map(lines.map((l) => [l.productId, l.product])).values()];
  const qty = (c: number) => (s.unit === 'trays' ? c * 4 : c);
  const unitWord = (n: number) => (s.unit === 'trays' ? (n === 1 ? 'חמגשית' : 'חמגשיות') : n === 1 ? 'קרטון' : 'קרטונים');
  const back = `/admin/stickers?${new URLSearchParams({ ...(day ? { d: day } : {}), p: prodDate, ...(sp.dish ? { dish: sp.dish } : {}) })}`;

  return (
    <>
      {/* the printer gets exactly one label per page, at the label's size */}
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
        <h1>מדבקות ייצור</h1>
        {lines.length > 0 && <PrintButton label={`הדפסת ${lines.length} מדבקות`} />}
      </div>
      <form method="get" className="card-box inline-form no-print" style={{ marginBottom: 14 }}>
        <div className="fld">
          <label htmlFor="d">יום אספקה</label>
          <select id="d" name="d" defaultValue={day}>
            {days.map((x) => (
              <option key={x} value={x}>
                {fmtDate(x)}
              </option>
            ))}
          </select>
        </div>
        <div className="fld">
          <label htmlFor="p">תאריך על המדבקה</label>
          <input id="p" name="p" type="date" defaultValue={prodDate} />
        </div>
        <div className="fld">
          <label htmlFor="dish">מנה</label>
          <select id="dish" name="dish" defaultValue={sp.dish || ''}>
            <option value="">כל המנות</option>
            {dishes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} · {p.name}
              </option>
            ))}
          </select>
        </div>
        <button className="btn-ghost sm">הצגה</button>
      </form>
      <p className="muted no-print">
        מדבקה אחת לכל מנה לכל כתובת אספקה, מהזמנות שאושרו. גודל המדבקה {s.w}×{s.h} מ״מ.
        {pending > 0 && ` ${pending} הזמנות ליום הזה עוד ממתינות לאישור ולא נכללות.`}
      </p>
      <p className="hint no-print">בחלון ההדפסה: לבחור את מדפסת המדבקות, שוליים "ללא", קנה מידה 100%, ולבטל "כותרות עליונות ותחתונות".</p>

      {lines.length === 0 ? (
        <p className="empty-state">אין מדבקות ליום הזה{pending ? ' (יש הזמנות שממתינות לאישור)' : ''}.</p>
      ) : (
        <div className="stk-sheet">
          {lines.map((l) => {
            const n = qty(l.cartons);
            return (
              <article className="stk" key={l.id} aria-label={`${l.order.site.name}, ${l.product.name}`}>
                <div className="stk-top">
                  <span>{l.order.customer.name}</span>
                  {s.bsd && <span>בס״ד</span>}
                </div>
                <div className="stk-site">{l.order.site.name}</div>
                <div className="stk-box">
                  <div className="stk-dish">{l.product.name}</div>
                  <div className="stk-qty">
                    <b>{n}</b>
                    <span>{unitWord(n)}</span>
                  </div>
                </div>
                <div className="stk-foot">
                  {s.barcode && (
                    <div className="stk-bcw">
                      <Barcode value={internalCode(l.product.sku, prodDate)} className="stk-bc" />
                      <span className="stk-bcn">{internalCode(l.product.sku, prodDate)}</span>
                    </div>
                  )}
                  <div className="stk-date">{dmy(prodDate)}</div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {me?.role === 'ADMIN' && (
        <form action={saveStickerSettings} className="card-box inline-form no-print" style={{ marginTop: 24 }}>
          <input type="hidden" name="back" value={back} />
          <strong>הגדרות המדבקה</strong>
          <div className="fld">
            <label htmlFor="w">רוחב (מ״מ)</label>
            <input id="w" name="w" type="number" min={20} max={150} defaultValue={s.w} dir="ltr" />
          </div>
          <div className="fld">
            <label htmlFor="h">גובה (מ״מ)</label>
            <input id="h" name="h" type="number" min={15} max={150} defaultValue={s.h} dir="ltr" />
          </div>
          <div className="fld">
            <label htmlFor="unit">כמות במדבקה</label>
            <select id="unit" name="unit" defaultValue={s.unit}>
              <option value="cartons">קרטונים</option>
              <option value="trays">חמגשיות (קרטון × 4)</option>
            </select>
          </div>
          <label className="opt">
            <input type="checkbox" name="bsd" defaultChecked={s.bsd} /> בס״ד בראש המדבקה
          </label>
          <label className="opt">
            <input type="checkbox" name="barcode" defaultChecked={s.barcode} /> ברקוד פנימי
          </label>
          <button className="btn sm">שמירה</button>
        </form>
      )}
    </>
  );
}
