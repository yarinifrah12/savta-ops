import AutoSubmit from '@/components/AutoSubmit';
import { currentUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { dayStrip, orderDays, stickerSettings, validIso } from '@/lib/admin-q';
import DayStrip from '@/components/DayStrip';
import { isoOf, israelNow } from '@/lib/orders';
import { saveStickerSettings } from '@/app/actions/admin';
import Link from 'next/link';
import PrintButton from '@/components/PrintButton';
import Barcode from '@/components/Barcode';

/**
 * Production stickers (owner, 2026-12-03): one small label per dish per delivery site, for a label printer.
 * Two print modes: a label printer (one label per page, page size = label size) or a full A4 sheet
 * (owner, 2026-12-13: labels 50×25 mm, a whole sheet at once), laid out edge to edge and centred on the page.
 * Content follows the stickers the factory already uses: a small top line, the site name large,
 * the dish in a box with the quantity, and the date underneath.
 */
const LIVE = ['APPROVED', 'IN_PRODUCTION', 'READY_TO_SHIP'];
const dmy = (iso: string) => iso.split('-').reverse().join('/');
/** Short date for the small label (dd/mm/yy), so the barcode keeps room to scan. */
const dmyShort = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`;
/** Internal barcode (provisional until the owner confirms a format): dish SKU + production date, e.g. 012-261203. */
const internalCode = (sku: string, iso: string) => `${sku}-${iso.slice(2).replace(/-/g, '')}`;

export default async function Stickers({
  searchParams,
}: {
  searchParams: Promise<{
    d?: string;
    p?: string;
    dish?: string;
    sheet?: string;
  }>;
}) {
  const sp = await searchParams;
  const me = await currentUser();
  const [days, s] = await Promise.all([orderDays(), stickerSettings()]);
  const day = validIso(sp.d) || days[0];
  const { list: strip, info: stripInfo } = await dayStrip(day);
  const sheet = sp.sheet === 'a4' || sp.sheet === 'roll' ? sp.sheet : s.sheet;
  const prodDate = validIso(sp.p) || isoOf(israelNow());
  const lines = day
    ? await db.orderLine.findMany({
        where: {
          order: {
            deliveryDate: new Date(`${day}T00:00:00Z`),
            status: { in: LIVE },
          },
          ...(sp.dish ? { productId: sp.dish } : {}),
        },
        include: {
          product: true,
          order: { include: { site: true, customer: true } },
        },
      })
    : [];
  const pending = day
    ? await db.order.count({
        where: {
          deliveryDate: new Date(`${day}T00:00:00Z`),
          status: 'PENDING_APPROVAL',
        },
      })
    : 0;
  // printed grouped by dish, like the production line works: all labels of one dish together
  lines.sort((a, b) => a.product.sku.localeCompare(b.product.sku) || a.order.site.name.localeCompare(b.order.site.name, 'he'));
  const dishes = [...new Map(lines.map((l) => [l.productId, l.product])).values()];
  const qty = (c: number) => (s.unit === 'trays' ? c * 4 : c);
  const unitWord = (n: number) => (s.unit === 'trays' ? (n === 1 ? 'חמגשית' : 'חמגשיות') : n === 1 ? 'קרטון' : 'קרטונים');
  // unit 'kg' (owner, 2026-12-13): one sticker per tray (2 kg), each showing the tray's kg; cartons × 4 stickers per line
  type Stk = { key: string; line: (typeof lines)[number]; n: string; unit: string };
  const kgFmt = (n: number) => n.toLocaleString('he-IL', { maximumFractionDigits: 2 });
  const stickers: Stk[] = lines.flatMap((l): Stk[] =>
    s.unit === 'kg'
      ? Array.from({ length: l.cartons * 4 }, (_, i) => ({ key: `${l.id}-${i}`, line: l, n: kgFmt(Number(l.product.trayKg)), unit: 'ק״ג' }))
      : [{ key: l.id, line: l, n: String(qty(l.cartons)), unit: unitWord(qty(l.cartons)) }],
  );
  // A4 sheet: as many labels as fit edge to edge in 200×287 mm, centred; one .stk-page per sheet
  const cols = s.cols;
  const aw = Math.floor(200 / cols); // sticker width on A4 (2 per row = 100 mm)
  const ah = Math.round(aw / 2); // keeps the 2:1 shape of the 5×2.5 cm label
  const rows = Math.max(1, Math.floor(287 / ah));
  const mx = ((210 - cols * aw) / 2).toFixed(1);
  const my = ((297 - rows * ah) / 2).toFixed(1);
  const lw = sheet === 'a4' ? aw : s.w;
  const lh = sheet === 'a4' ? ah : s.h;
  const perPage = cols * rows;
  // label roll: `across` labels side by side, one row per printed page
  const across = s.across;
  const edge = 2; // liner edge on each side, mm
  const rollW = +(across * s.w + (across - 1) * s.gap + 2 * edge).toFixed(1);
  const per = sheet === 'a4' ? perPage : across;
  const pages = Array.from({ length: Math.ceil(stickers.length / per) }, (_, i) => stickers.slice(i * per, (i + 1) * per));
  const back = `/admin/stickers?${new URLSearchParams({ ...(day ? { d: day } : {}), p: prodDate, ...(sp.dish ? { dish: sp.dish } : {}) })}`;

  return (
    <>
      {/* the printer gets exactly one label per page, at the label's size */}
      <style>
        {sheet === 'a4'
          ? `
        @media print {
          @page { size: A4; margin: ${my}mm ${mx}mm; }
          html, body { background: #fff !important; }
          .adm-wrap { padding: 0 !important; max-width: none !important; margin: 0 !important; }
          .stk-sheet { padding: 0 !important; background: none !important; border-radius: 0 !important; }
          .stk-page { break-after: page; page-break-after: always; margin: 0 !important; box-shadow: none !important; }
          .stk-page:last-child { break-after: auto; page-break-after: auto; }
          .stk { border: 0 !important; outline: 0.1mm dashed #bbb; outline-offset: -0.05mm; box-shadow: none !important; border-radius: 0 !important; margin: 0 !important; }
        }
        .stk-sheet { display: grid; gap: 14px; justify-content: center; }
        .stk-page { display: grid; grid-template-columns: repeat(${cols}, ${aw}mm); grid-auto-rows: ${ah}mm; gap: 0; background: #fff; box-shadow: 0 1px 4px rgb(0 0 0 / 0.15); width: ${cols * aw}mm; }
        .stk-page .stk { border-radius: 0; outline: 0.1mm dashed #bbb; border: 0; }
        .stk { width: ${aw}mm; height: ${ah}mm; padding: ${(ah * 0.07).toFixed(2)}mm ${(aw * 0.05).toFixed(2)}mm; row-gap: ${(ah * 0.04).toFixed(2)}mm; }
      `
          : `
        @media print {
          @page { size: ${rollW}mm ${s.h}mm; margin: 0; }
          html, body { background: #fff !important; }
          .adm-wrap { padding: 0 !important; max-width: none !important; margin: 0 !important; }
          .stk-sheet { display: block !important; padding: 0 !important; background: none !important; }
          .stk-roll { box-shadow: none !important; margin: 0 !important; break-after: page; page-break-after: always; }
          .stk-roll:last-child { break-after: auto; page-break-after: auto; }
          .stk { border: 0 !important; box-shadow: none !important; margin: 0 !important; }
        }
        .stk-sheet { display: grid; gap: 10px; justify-content: center; }
        .stk-roll { display: grid; grid-template-columns: repeat(${across}, ${s.w}mm); column-gap: ${s.gap}mm; padding: 0 ${edge}mm; width: ${rollW}mm; height: ${s.h}mm; box-sizing: border-box; background: #fff; box-shadow: 0 1px 4px rgb(0 0 0 / 0.15); }
        .stk { width: ${s.w}mm; height: ${s.h}mm; padding: ${(s.h * 0.07).toFixed(2)}mm ${(s.w * 0.05).toFixed(2)}mm; row-gap: ${(s.h * 0.04).toFixed(2)}mm; }
      `}
      </style>
      <div className="adm-bar no-print">
        <h1>מדבקות ייצור</h1>
        {day && (
          <Link className="btn-ghost sm" href={`/admin/production?d=${day}`}>
            חזרה לדוח הייצור
          </Link>
        )}
        {stickers.length > 0 && <PrintButton label={`הדפסת ${stickers.length} מדבקות`} />}
      </div>
      <div className="inline-form no-print" role="group" aria-label="סוג הדפסה" style={{ marginBottom: 12 }}>
        <span>הדפסה על:</span>
        <Link
          className={sheet === 'roll' ? 'btn sm' : 'btn-ghost sm'}
          aria-current={sheet === 'roll' ? 'true' : undefined}
          href={`/admin/stickers?${new URLSearchParams({ ...(day ? { d: day } : {}), p: prodDate, ...(sp.dish ? { dish: sp.dish } : {}), sheet: 'roll' })}`}
        >
          גליל במדפסת מדבקות
        </Link>
        <Link
          className={sheet === 'a4' ? 'btn sm' : 'btn-ghost sm'}
          aria-current={sheet === 'a4' ? 'true' : undefined}
          href={`/admin/stickers?${new URLSearchParams({ ...(day ? { d: day } : {}), p: prodDate, ...(sp.dish ? { dish: sp.dish } : {}), sheet: 'a4' })}`}
        >
          דף A4 (כל המדבקות יחד)
        </Link>
      </div>
      <DayStrip list={strip} info={stripInfo} day={day} base="/admin/stickers" />
      <form method="get" className="card-box inline-form no-print" style={{ marginBottom: 14 }}>
        {day && <input type="hidden" name="d" value={day} />}
        <div className="fld">
          <label htmlFor="p">תאריך ייצור (נכנס לברקוד)</label>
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
        <AutoSubmit />
      </form>
      <p className="muted no-print">
        מדבקה אחת לכל מנה לכל כתובת אספקה, מהזמנות שאושרו. גודל המדבקה {lw}×{lh} מ״מ.
        {pending > 0 && ` ${pending} הזמנות ליום הזה עוד ממתינות לאישור ולא נכללות.`}
      </p>
      <p className="hint no-print">
        {sheet === 'a4'
          ? `דף A4 מלא: ${perPage} מדבקות בדף (${cols} בשורה × ${rows} שורות, כל מדבקה ${aw}×${ah} מ״מ), צמודות זו לזו עם קו חיתוך דק. ${stickers.length} מדבקות = ${pages.length} ${pages.length === 1 ? 'דף' : 'דפים'}. בחלון ההדפסה: גודל נייר A4, שוליים "ברירת מחדל", קנה מידה 100%, ולבטל "כותרות עליונות ותחתונות".`
          : `גליל: ${across} מדבקות ${s.w}×${s.h} מ״מ בכל שורה, רווח ${s.gap} מ״מ ביניהן. כל שורה היא "עמוד" ברוחב ${rollW} מ״מ. בחלון ההדפסה: לבחור את מדפסת המדבקות, שוליים "ללא", קנה מידה 100%, ולבטל "כותרות עליונות ותחתונות". אם ההדפסה זזה הצידה, מתקנים את הרווח בהגדרות למטה.`}
      </p>

      {lines.length === 0 ? (
        <p className="empty-state">אין מדבקות ליום הזה{pending ? ' (יש הזמנות שממתינות לאישור)' : ''}.</p>
      ) : (
        <div className="stk-sheet">
          {pages.map((pg, pi) => (
            <div
              className={sheet === 'a4' ? 'stk-page' : 'stk-roll'}
              key={pi}
              aria-label={sheet === 'a4' ? `דף ${pi + 1} מתוך ${pages.length}` : `שורה ${pi + 1}`}
            >
              {pg.map(({ key, line: l, n, unit }) => (
                <article className="stk" key={key} aria-label={`${s.brand || l.order.customer.name} ${l.order.site.name}, ${l.product.name}`}>
                  <div className="stk-top">
                    <span className="stk-who">
                      {s.brand || l.order.customer.name} - {l.order.site.name}
                    </span>
                    {s.bsd && <span className="stk-bsd">בס״ד</span>}
                  </div>
                  <div className="stk-box">
                    <div className="stk-dish">{l.product.name}</div>
                    <div className="stk-qty">
                      <b>{n}</b>
                      <span>{unit}</span>
                    </div>
                  </div>
                  <div className="stk-foot">
                    <div className="stk-date">{s.barcode ? dmyShort(isoOf(l.order.deliveryDate)) : dmy(isoOf(l.order.deliveryDate))}</div>
                    {s.barcode && (
                      <div className="stk-bcw">
                        <Barcode value={internalCode(l.product.sku, prodDate)} className="stk-bc" module="0.5cqw" />
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ))}
        </div>
      )}

      {me?.role === 'ADMIN' && (
        <form action={saveStickerSettings} className="card-box inline-form no-print" style={{ marginTop: 24 }}>
          <input type="hidden" name="back" value={back} />
          <strong>הגדרות המדבקה</strong>
          <div className="fld">
            <label htmlFor="cols">מדבקות בשורה בדף A4</label>
            <input id="cols" name="cols" type="number" min={1} max={6} defaultValue={s.cols} dir="ltr" />
          </div>
          <div className="fld">
            <label htmlFor="across">מדבקות בשורה בגליל</label>
            <input id="across" name="across" type="number" min={1} max={4} defaultValue={s.across} dir="ltr" />
          </div>
          <div className="fld">
            <label htmlFor="brand">שם בראש המדבקה</label>
            <input id="brand" name="brand" maxLength={30} defaultValue={s.brand} placeholder="ריק = שם הלקוח" />
          </div>
          <div className="fld">
            <label htmlFor="gap">רווח בין מדבקות בגליל (מ״מ)</label>
            <input id="gap" name="gap" type="number" min={0} max={20} step={0.5} defaultValue={s.gap} dir="ltr" />
          </div>
          <div className="fld">
            <label htmlFor="w">רוחב מדבקה בגליל (מ״מ)</label>
            <input id="w" name="w" type="number" min={20} max={150} defaultValue={s.w} dir="ltr" />
          </div>
          <div className="fld">
            <label htmlFor="h">גובה מדבקה בגליל (מ״מ)</label>
            <input id="h" name="h" type="number" min={15} max={150} defaultValue={s.h} dir="ltr" />
          </div>
          <div className="fld">
            <label htmlFor="unit">כמות במדבקה</label>
            <select id="unit" name="unit" defaultValue={s.unit}>
              <option value="kg">ק״ג: מדבקה לכל חמגשית (2 ק״ג)</option>
              <option value="cartons">קרטונים</option>
              <option value="trays">חמגשיות (קרטון × 4)</option>
            </select>
          </div>
          <div className="fld">
            <label htmlFor="sheet">ברירת מחדל להדפסה</label>
            <select id="sheet" name="sheet" defaultValue={s.sheet}>
              <option value="roll">מדפסת מדבקות</option>
              <option value="a4">דף A4</option>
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
