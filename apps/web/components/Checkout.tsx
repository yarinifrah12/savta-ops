'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { cart, cartonsOf, initCart, mathLabel, useCart, type Delivery } from '@/lib/cart-client';
import { submitOrder } from '@/app/actions/shop';
import CustomerHeader from './CustomerHeader';
import { Stepper } from './Shop';

type Site = { id: string; name: string; address: string; note: string | null };
type P = { id: string; sku: string; name: string; sensitivity: string };

const dayFmt = (iso: string) =>
  new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

export default function Checkout(props: {
  userId: string;
  customerName: string;
  me: { name: string; phone: string; email: string };
  sites: Site[];
  dates: string[];
  windows: string[];
  products: P[];
}) {
  initCart(props.userId);
  const c = useCart();
  const router = useRouter();
  const byId = Object.fromEntries(props.products.map((p) => [p.id, p]));
  const saved = c.delivery;
  const [d, setD] = useState<Delivery>(() => ({
    siteId: props.sites[0]?.id || '',
    date: '', // never pre-selected: the customer picks the delivery date themselves (owner, 2026-12-14)
    window: props.windows[0],
    name: props.me.name,
    phone: props.me.phone,
    email: props.me.email,
    note: '',
  }));
  const applied = useRef(false);
  useEffect(() => {
    if (applied.current || !saved) return;
    applied.current = true;
    setD((x) => ({
      ...x,
      ...saved,
      siteId: props.sites.some((s) => s.id === saved.siteId) ? saved.siteId : x.siteId,
      date: props.dates.includes(saved.date) ? saved.date : '',
    }));
  }, [saved, props.sites, props.dates]);

  const [err, setErr] = useState('');
  const dateRef = useRef<HTMLDivElement>(null);
  const askDate = () => {
    dateRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    (dateRef.current?.querySelector('button') as HTMLButtonElement | null)?.focus({ preventScroll: true });
  };
  // Opening the checkout with no date chosen brings the date choice into view.
  useEffect(() => {
    const t = setTimeout(() => {
      if (!d.date) askDate();
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [sending, setSending] = useState(false);
  const up = (k: keyof Delivery, v: string) => {
    const next = { ...d, [k]: v };
    setD(next);
    cart.setDelivery(next);
  };

  const ids = Object.keys(c.lines).filter((id) => byId[id]);
  const n = cartonsOf({ ...c, lines: Object.fromEntries(ids.map((id) => [id, c.lines[id]])) });
  const sunday = d.date && new Date(`${d.date}T00:00:00Z`).getUTCDay() === 0;
  const blocked = new Set(ids.filter((id) => sunday && byId[id].sensitivity === 'גבוהה'));

  async function send() {
    setErr('');
    if (!props.sites.length) return setErr('אין כתובת אספקה בחשבון. נא לפנות אלינו כדי להוסיף אחת.');
    if (!d.date) {
      askDate();
      return setErr('צריך לבחור תאריך אספקה.');
    }
    setSending(true);
    const r = await submitOrder({
      siteId: d.siteId,
      deliveryDate: d.date,
      window: d.window,
      contactName: d.name,
      contactPhone: d.phone,
      contactEmail: d.email,
      note: d.note || undefined,
      lines: ids.map((id) => ({ productId: id, cartons: c.lines[id] })),
    });
    setSending(false);
    if (!r.ok) {
      setErr(r.error);
      return;
    }
    cart.clearLines();
    router.push(`/orders/${r.orderId}?new=1`);
  }

  return (
    <>
      <CustomerHeader userId={props.userId} customerName={props.customerName} active="checkout" />
      <main id="main" className="page flow">
        <h1>פרטי אספקה וסיכום</h1>
        <p className="lede">מזמינים לפחות שבוע מראש. הזמנה עד 12:00 יכולה לצאת לאספקה בעוד 7 ימים. ההפצה בימים ראשון, שלישי וחמישי.</p>

        <div ref={dateRef} className={`date-pick${d.date ? '' : ' need'}`}>
          <h2 className="q-title" id="qd">
            תאריך אספקה
          </h2>
          {!d.date && <p className="need-msg">בחרו תאריך אספקה להזמנה הזו</p>}
          <div className="win-grid" role="radiogroup" aria-labelledby="qd">
            {props.dates.map((x) => (
              <button key={x} type="button" className="chip win" role="radio" aria-checked={d.date === x} onClick={() => up('date', x)}>
                {dayFmt(x)}
              </button>
            ))}
          </div>
        </div>

        <h2 className="q-title" id="qw">
          שעת אספקה
        </h2>
        <div className="win-grid" role="radiogroup" aria-labelledby="qw">
          {props.windows.map((w) => (
            <button key={w} type="button" className="chip win" role="radio" aria-checked={d.window === w} onClick={() => up('window', w)}>
              <span dir="ltr">{w}</span>
            </button>
          ))}
        </div>
        <p className="hint">חלון האספקה הוא בקשה. השעה הסופית נקבעת בתכנון המסלול.</p>

        <h2 className="q-title" id="qs">
          כתובת למשלוח
        </h2>
        {props.sites.length ? (
          <div className="site-grid" role="radiogroup" aria-labelledby="qs">
            {props.sites.map((s) => (
              <button key={s.id} type="button" className="date-card site-card" role="radio" aria-checked={d.siteId === s.id} onClick={() => up('siteId', s.id)}>
                <span className="dc-day">
                  <b>{s.name}</b>
                </span>
                <span className="site-addr">{s.address}</span>
                <span className="site-note">{s.note || ' '}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="cx-note warn">אין עדיין כתובת אספקה בחשבון. נא לפנות אלינו כדי להוסיף אחת.</p>
        )}

        <h2 className="q-title">איש קשר לקבלת המשלוח</h2>
        <div className="contact-grid">
          <div className="fld">
            <label htmlFor="c-name">שם</label>
            <input id="c-name" autoComplete="name" value={d.name} onChange={(e) => up('name', e.target.value)} />
          </div>
          <div className="fld">
            <label htmlFor="c-phone">טלפון נייד</label>
            <input id="c-phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" value={d.phone} onChange={(e) => up('phone', e.target.value)} />
          </div>
          <div className="fld">
            <label htmlFor="c-email">מייל</label>
            <input id="c-email" type="email" autoComplete="email" dir="ltr" value={d.email} onChange={(e) => up('email', e.target.value)} />
          </div>
        </div>

        <div className="review">
          <section className="box">
            <div className="box-head">
              <h2>מנות ({ids.length})</h2>
              <Link href="/">הוספת מנות</Link>
            </div>
            {ids.length ? (
              <ul className="rv-lines">
                {ids.map((id) => (
                  <li key={id} className={blocked.has(id) ? 'bad' : ''}>
                    <div className="rv-name">
                      <b>{byId[id].name}</b>
                      <span>
                        מק״ט {byId[id].sku} · {mathLabel(c.lines[id])}
                      </span>
                      {blocked.has(id) && <span className="field-error">לא מסופק ביום ראשון. הסירו או שנו תאריך.</span>}
                    </div>
                    <Stepper id={id} q={c.lines[id]} sm label={byId[id].name} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty-state">
                <strong>העגלה ריקה</strong>
                <Link className="btn-link" href="/">
                  לבחירת מנות
                </Link>
              </div>
            )}
          </section>
          <section className="box">
            <div className="box-head">
              <h2>הערה למשלוח</h2>
              <span>לא חובה</span>
            </div>
            <label className="sr" htmlFor="note">
              הערה למשלוח
            </label>
            <textarea id="note" rows={2} maxLength={500} placeholder="למשל: פריקה ברמפה האחורית" value={d.note} onChange={(e) => up('note', e.target.value)} />
          </section>
        </div>
        <aside className="review-total">
          <div className="totals one">
            <div>
              <b>{n}</b>
              <span>סה״כ קרטונים</span>
            </div>
          </div>
          <p className="hint">המשקל הוא הערכה (כ־8 ק״ג לקרטון). המשקל הסופי נשקל באריזה ומופיע בתעודת המשלוח.</p>
          {err && (
            <p className="form-msg err" role="alert">
              {err}
            </p>
          )}
          <button className="btn" disabled={!ids.length || blocked.size > 0 || sending} onClick={send} data-testid="submit-order">
            {sending ? 'שולח…' : d.date ? `שליחת הזמנה · ${n} קרטונים` : 'בחירת תאריך אספקה'}
          </button>
        </aside>
      </main>
    </>
  );
}
