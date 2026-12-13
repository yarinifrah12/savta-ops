'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { ICON } from '@/lib/icons';
import { cart, cartonsOf, mathLabel, useCart } from '@/lib/cart-client';
import { toggleFavorite } from '@/app/actions/shop';
import CustomerHeader from './CustomerHeader';

export type ShopProduct = { id: string; sku: string; name: string; desc: string | null; category: string; sensitivity: string; photo: string | null };

const CAT_STYLE: Record<string, [string, string]> = {
  פחמימה: ['#F6EAD2', '#7A5212'],
  ירקנית: ['#E3EEDC', '#3E6230'],
  בשר: ['#F2DEDA', '#7E2A1E'],
  עוף: ['#F7E6D2', '#8A4B12'],
  דג: ['#DDE8F0', '#2F5A85'],
  רטבים: ['#EFE3EC', '#6B3560'],
  תוספות: ['#EEE8E0', '#5C5048'],
};
const CAT_PHOTO: Record<string, string> = { פחמימה: '003', ירקנית: '018', בשר: '029', עוף: '039', דג: '050', רטבים: '062', תוספות: '058' };
const Svg = ({ html }: { html: string }) => <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} />;

export function Stepper({ id, q, sm, label }: { id: string; q: number; sm?: boolean; label: string }) {
  const [v, setV] = useState(String(q));
  useEffect(() => setV(String(q)), [q]);
  return (
    <div className={`stepper ${sm ? 'sm' : ''}`} role="group" aria-label={`כמות קרטונים ל${label}`}>
      <button type="button" aria-label="הוספת קרטון" data-testid="qty-plus" onClick={() => cart.set(id, q + 1)}>
        +
      </button>
      <input
        inputMode="numeric"
        aria-label="קרטונים"
        data-testid="qty-input"
        value={v}
        onChange={(e) => setV(e.target.value.replace(/\D/g, '').slice(0, 3))}
        onBlur={() => {
          const n = parseInt(v, 10);
          if (Number.isInteger(n) && n >= 1) cart.set(id, n);
          else setV(String(q));
        }}
      />
      <button type="button" aria-label={q === 1 ? 'הסרה מהעגלה' : 'הפחתת קרטון'} data-testid="qty-minus" onClick={() => cart.set(id, q - 1)}>
        {q === 1 ? <Svg html={ICON.close} /> : '−'}
      </button>
    </div>
  );
}

function ProductCard({ p, q, fav, onFav, blocked, guest }: { p: ShopProduct; q: number; fav: boolean; onFav: () => void; blocked: boolean; guest?: boolean }) {
  const [bg, ink] = CAT_STYLE[p.category] || CAT_STYLE['תוספות'];
  const isBlocked = blocked && !q;
  return (
    <article
      className={`pcard ${q ? 'in' : ''} ${isBlocked ? 'blocked' : ''}`}
      style={{ ['--tile-bg' as string]: bg, ['--tile-ink' as string]: ink }}
      aria-label={p.name}
    >
      <div className={`pimg ${p.photo ? 'has' : 'ph'}`}>
        {p.photo ? <img src={p.photo} alt={p.name} loading="lazy" decoding="async" /> : null}
        {p.sensitivity === 'גבוהה' && <span className="ribbon">רגישות גבוהה</span>}
        {!guest && (
          <button className="fav" aria-pressed={fav} aria-label={fav ? 'הסרה מהמועדפים' : 'הוספה למועדפים'} onClick={onFav}>
            <Svg html={ICON.heart(fav)} />
          </button>
        )}
      </div>
      <div className="pbody">
        <span className="psku">
          {p.category} · מק״ט {p.sku}
        </span>
        <h3>{p.name}</h3>
        <p className="pdesc">{p.desc || ' '}</p>
      </div>
      <div className="pfoot">
        <div className="pprice">
          <span>קרטון · 4 חמגשיות · כ־8 ק״ג</span>
        </div>
        {guest ? (
          <Link className="addpill" href="/login" data-testid="login-to-order" aria-label={`כניסה כדי להזמין ${p.name}`}>
            כניסה להזמנה
          </Link>
        ) : isBlocked ? (
          <p className="blocked-note">לא מסופק ביום ראשון</p>
        ) : q ? (
          <Stepper id={p.id} q={q} label={p.name} />
        ) : (
          <button className="addpill" data-testid="add-to-order" aria-label={`הוספת קרטון ${p.name}`} onClick={() => cart.add(p.id)}>
            + הוספה
          </button>
        )}
      </div>
      {q > 0 && <div className="math">{mathLabel(q)}</div>}
    </article>
  );
}

export default function Shop(props: {
  userId: string;
  customerName: string;
  products: ShopProduct[];
  favs: string[];
  recent: string[];
  /** not signed in as a customer: catalog only, no cart. staff = signed in as staff/admin (preview). */
  guest?: { staff: boolean };
}) {
  const router = useRouter();
  const sp = useSearchParams();
  const c = useCart();
  const [openCat, setOpenCat] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [drawer, setDrawer] = useState(sp.get('cart') === '1');
  const [favs, setFavs] = useState(new Set(props.favs));
  const [, start] = useTransition();
  const panelRef = useRef<HTMLHeadingElement>(null);
  const drawerRef = useRef<HTMLHeadingElement>(null);

  const cats = useMemo(() => [...new Set(props.products.map((p) => p.category))], [props.products]);
  const byId = useMemo(() => Object.fromEntries(props.products.map((p) => [p.id, p])), [props.products]);
  const sunday = c.delivery ? new Date(`${c.delivery.date}T00:00:00Z`).getUTCDay() === 0 : false;
  const blocked = (p: ShopProduct) => sunday && p.sensitivity === 'גבוהה';

  useEffect(() => {
    if (drawer) drawerRef.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [drawer]);

  const openCategory = (cat: string | null) => {
    setQ('');
    setOpenCat(cat);
    // Wait for the menu to close and the category to render, then bring its heading just under the sticky header.
    if (cat)
      setTimeout(() => {
        const h = panelRef.current;
        if (!h) return;
        const hdr = document.querySelector('.topbar')?.getBoundingClientRect().height || 0;
        window.scrollTo({ top: Math.max(0, h.getBoundingClientRect().top + window.scrollY - hdr - 12), behavior: 'smooth' });
        h.focus({ preventScroll: true });
      }, 60);
  };
  const onFav = (p: ShopProduct) => {
    const on = !favs.has(p.id);
    const next = new Set(favs);
    if (on) next.add(p.id);
    else next.delete(p.id);
    setFavs(next);
    start(() => toggleFavorite(p.id, on));
  };
  const card = (p: ShopProduct) => (
    <ProductCard key={p.id} p={p} q={c.lines[p.id] || 0} fav={favs.has(p.id)} onFav={() => onFav(p)} blocked={blocked(p)} guest={!!props.guest} />
  );

  const term = q.trim();
  const results = term ? props.products.filter((p) => p.name.includes(term) || p.sku.includes(term)) : [];
  const recent = props.recent.map((id) => byId[id]).filter(Boolean);
  const favList = [...favs]
    .filter((id) => !props.recent.includes(id))
    .map((id) => byId[id])
    .filter(Boolean);
  const n = cartonsOf(c);
  const lineIds = Object.keys(c.lines).filter((id) => byId[id]);

  return (
    <>
      <CustomerHeader
        guest={props.guest}
        userId={props.userId}
        customerName={props.customerName}
        active="shop"
        cats={cats}
        openCat={openCat}
        onCat={openCategory}
        q={q}
        onQ={setQ}
        onCart={() => setDrawer(true)}
      />
      <main id="main">
        {props.guest ? (
          <section className="gate" aria-labelledby="gt">
            <div className="gate-in">
              <div>
                <h2 id="gt">{props.guest.staff ? 'תצוגת החנות, כמו שלקוח רואה' : 'הזמנות לעסקים בלבד'}</h2>
                <p>
                  {props.guest.staff ? 'את/ה מחובר/ת כצוות, לכן אי אפשר להוסיף לעגלה מכאן.' : 'כדי להזמין צריך להתחבר. עסק שעוד אין לו חשבון? נשמח לפתוח לכם.'}
                </p>
              </div>
              <Link className="gate-btn" href={props.guest.staff ? '/admin' : '/login'}>
                {props.guest.staff ? 'חזרה לניהול' : 'כניסה'}
              </Link>
            </div>
          </section>
        ) : c.delivery ? (
          <section className="gate set" aria-label="פרטי אספקה">
            <div className="gate-in">
              <div>
                <h2>
                  אספקה ב־
                  {new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: 'UTC' }).format(
                    new Date(`${c.delivery.date}T00:00:00Z`),
                  )}
                </h2>
                <p>
                  <span dir="ltr">{c.delivery.window}</span> · {c.delivery.name}
                </p>
              </div>
              <Link className="gate-btn" href="/checkout">
                שינוי
              </Link>
            </div>
          </section>
        ) : (
          <section className="gate" aria-labelledby="gt">
            <div className="gate-in">
              <div>
                <h2 id="gt">בחירת מועד ואספקה</h2>
                <p>אפשר לבחור מנות עכשיו, ואת הכתובת והתאריך בסיום</p>
              </div>
              <Link className="gate-btn" href="/checkout">
                בחירת מועד
              </Link>
            </div>
          </section>
        )}

        {term ? (
          <section className="home-sec" aria-live="polite">
            <h2 className="sec-title">
              תוצאות עבור “{term}” <span className="muted">({results.length})</span>
            </h2>
            {results.length ? <div className="grid">{results.map(card)}</div> : <p className="empty-state">לא נמצאו מנות.</p>}
          </section>
        ) : (
          <>
            <section className="home-sec" aria-labelledby="h-coll">
              <h2 className="sec-title" id="h-coll">
                המטבח של סבתא
              </h2>
              <div className="coll" role="group" aria-label="קטגוריות">
                {cats.map((cat) => (
                  <button
                    key={cat}
                    className="coll-card"
                    aria-expanded={openCat === cat}
                    aria-controls="cat-open"
                    onClick={() => openCategory(openCat === cat ? null : cat)}
                  >
                    {CAT_PHOTO[cat] && (
                      <div className="coll-img">
                        <img src={`/photos/${CAT_PHOTO[cat]}.jpg`} alt="" loading="lazy" />
                      </div>
                    )}
                    <span className="coll-pill">
                      {cat} <span>{props.products.filter((p) => p.category === cat).length} מנות</span>
                    </span>
                  </button>
                ))}
              </div>
              {openCat && (
                <section className="cat-open" id="cat-open" aria-labelledby="cat-open-h">
                  <div className="cat-open-head">
                    <h2 id="cat-open-h" tabIndex={-1} ref={panelRef}>
                      {openCat} <span>{props.products.filter((p) => p.category === openCat).length} מנות</span>
                    </h2>
                    <button className="btn-ghost sm" onClick={() => setOpenCat(null)}>
                      סגירה
                    </button>
                  </div>
                  <div className="grid">{props.products.filter((p) => p.category === openCat).map(card)}</div>
                </section>
              )}
            </section>
            {recent.length > 0 && (
              <section className="home-sec">
                <h2 className="sec-title">הזמנתם לאחרונה</h2>
                <div className="grid">{recent.map(card)}</div>
              </section>
            )}
            {favList.length > 0 && (
              <section className="home-sec">
                <h2 className="sec-title">המועדפים שלכם</h2>
                <div className="grid">{favList.map(card)}</div>
              </section>
            )}
          </>
        )}
      </main>

      {!props.guest && n > 0 && !drawer && (
        <div className="orderbar">
          <div className="info">
            <b>{mathLabel(n)}</b>
            {lineIds.length} מנות
          </div>
          <button className="btn" onClick={() => setDrawer(true)}>
            לעגלה
          </button>
        </div>
      )}

      {!props.guest && drawer && (
        <>
          <div className="scrim" onClick={() => setDrawer(false)} />
          <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="dh">
            <div className="drawer-head">
              <h2 id="dh" tabIndex={-1} ref={drawerRef}>
                העגלה שלך
              </h2>
              <button className="icon-btn" aria-label="סגירה" onClick={() => setDrawer(false)}>
                <Svg html={ICON.close} />
              </button>
            </div>
            {lineIds.length ? (
              <ul className="dlines">
                {lineIds.map((id) => (
                  <li key={id}>
                    <div className="dl-name">
                      <b>{byId[id].name}</b>
                      <span>{mathLabel(c.lines[id])}</span>
                    </div>
                    <Stepper id={id} q={c.lines[id]} sm label={byId[id].name} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="panel-empty">
                העגלה ריקה.
                <br />
                לחצו “הוספה” על מנה כדי להוסיף קרטון.
              </div>
            )}
            <div className="drawer-foot">
              <div className="totals one">
                <div>
                  <b>{n}</b>
                  <span>סה״כ קרטונים</span>
                </div>
              </div>
              <button className="btn" disabled={!lineIds.length} onClick={() => router.push('/checkout')}>
                לסיום ההזמנה
              </button>
              <button className="btn-ghost" onClick={() => setDrawer(false)}>
                המשך בבחירה
              </button>
            </div>
          </aside>
        </>
      )}
    </>
  );
}
