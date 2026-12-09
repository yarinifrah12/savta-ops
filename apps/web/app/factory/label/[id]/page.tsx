import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { cartonCode, ddmmyyyy } from '@/lib/factory';
import { confirmPrinted } from '@/app/actions/factory';
import Barcode from '@/components/Barcode';
import AutoPrint from './AutoPrint';

/**
 * Carton label, 10 × 10 cm (owner, 2026-11-09). The design is the owner's background; the system prints only what
 * changes per carton on the design's lines: production date, expiry, weight and the carton barcode.
 * The browser cannot tell whether the printer printed, so a person confirms it; until then it stays "waiting".
 */
export default async function CartonLabel({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ again?: string }> }) {
  const { id } = await params;
  const { again } = await searchParams;
  const c = await db.carton.findUnique({ where: { id }, include: { product: true, order: { include: { lines: true } } } });
  if (!c || !c.closedAt) notFound();
  const total = c.order.lines.reduce((s, l) => s + l.cartons, 0);
  const exp = c.product.shelfLifeDays ? new Date(c.prodDate.getTime() + c.product.shelfLifeDays * 86400000) : null;
  const code = cartonCode(c.seq);
  const back = `/factory/pick/${c.orderId}`;
  return (
    <>
      <style>{`
        @media print {
          @page { size: 100mm 100mm; margin: 0; }
          html, body { background: #fff !important; }
          .adm-wrap { padding: 0 !important; margin: 0 !important; max-width: none !important; }
          .clabel { border: 0 !important; }
        }
      `}</style>
      <div className="adm-bar no-print">
        <h1>
          מדבקת קרטון {c.n}/{total}
        </h1>
        <Link className="btn-ghost sm" href={back}>
          חזרה לליקוט
        </Link>
      </div>
      <div className="card-box no-print" style={{ marginBottom: 14 }}>
        <p>
          <b>{c.product.name}</b> · <span dir="ltr">{code}</span> · {Number(c.weightKg).toLocaleString('he-IL')} ק״ג
        </p>
        <AutoPrint once={!again && c.prints === 0} />
        <p>המדבקה הודפסה?</p>
        <form action={confirmPrinted} className="inline-form">
          <input type="hidden" name="cartonId" value={c.id} />
          <input type="hidden" name="again" value={c.prints ? '1' : '0'} />
          <input type="hidden" name="back" value={back} />
          <button className="btn" data-testid="label-ok">
            כן, הודפסה
          </button>
          <Link className="btn-ghost sm" href={back}>
            לא, אדפיס אחר כך
          </Link>
        </form>
        {!exp && <p className="hint">אין תוקף למנה הזו בקטלוג, ולכן שורת התוקף ריקה. אפשר להגדיר ימי תוקף בקטלוג.</p>}
      </div>
      <article className="clabel" aria-label={`מדבקת קרטון ${code}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="cl-bg" src="/carton-label-bg.jpg" alt="" />
        <span className="cl-v cl-pd">{ddmmyyyy(c.prodDate)}</span>
        <span className="cl-v cl-exp">{exp ? ddmmyyyy(exp) : ''}</span>
        <span className="cl-v cl-wt">{Number(c.weightKg).toLocaleString('he-IL', { maximumFractionDigits: 3 })}</span>
        <span className="cl-bcx">
          <Barcode value={code} className="cl-bc" />
          <small dir="ltr">{code}</small>
        </span>
      </article>
    </>
  );
}
