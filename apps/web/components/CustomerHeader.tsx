'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ICON } from '@/lib/icons';
import { cartonsOf, initCart, useCart } from '@/lib/cart-client';
import { logoutAction } from '@/app/actions/auth';

const Svg = ({ html }: { html: string }) => <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} />;

export default function CustomerHeader(props: {
  userId: string;
  customerName: string;
  active?: 'shop' | 'orders' | 'checkout';
  cats?: string[];
  openCat?: string | null;
  onCat?: (c: string | null) => void;
  q?: string;
  onQ?: (q: string) => void;
  onCart?: () => void;
  guest?: { staff: boolean };
}) {
  initCart(props.userId);
  const c = useCart();
  const n = cartonsOf(c);
  const [acct, setAcct] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === 'Escape' && (setAcct(false), setMenu(false));
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, []);
  // Mobile menu: the page behind it stops scrolling, and the panel itself scrolls when it is taller than the space under the header.
  const menuRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!menu) return;
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = 'hidden';
    const fit = () => {
      const el = menuRef.current;
      if (el) el.style.maxHeight = `${Math.max(160, window.innerHeight - el.getBoundingClientRect().top)}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => {
      root.style.overflow = prev;
      window.removeEventListener('resize', fit);
    };
  }, [menu]);
  return (
    <header className="topbar dark">
      <div className="topbar-in">
        <div className="tb-side">
          {props.cats && (
            <button className="tb-ico only-m" aria-expanded={menu} aria-label="תפריט" onClick={() => setMenu(!menu)}>
              <Svg html={ICON.menu} />
            </button>
          )}
          <Link className="tb-txt" href="/" aria-current={props.active === 'shop' ? 'page' : undefined}>
            החנות
          </Link>
        </div>
        <Link className="brand-c" href="/" aria-label="סבתא מסעודי, לדף הבית">
          <span className="logo" aria-hidden="true" />
          <span className="brand-name">סבתא מסעודי</span>
          <small>— אוכל ביתי לעסקים —</small>
        </Link>
        <div className="tb-side end">
          {props.guest ? (
            <Link className="btn-ghost sm" href={props.guest.staff ? '/admin' : '/login'} data-testid="header-login">
              {props.guest.staff ? 'לניהול' : 'כניסה'}
            </Link>
          ) : (
            <>
              <div className="acct">
                <button className="tb-ico" aria-expanded={acct} aria-haspopup="true" aria-label="החשבון שלי" onClick={() => setAcct(!acct)}>
                  <Svg html={ICON.user} />
                  <i className="on-dot" aria-hidden="true" />
                </button>
                {acct && (
                  <div className="acct-menu" role="menu">
                    <p>
                      שלום, <b>{props.customerName}</b>
                    </p>
                    <Link role="menuitem" href="/orders">
                      ההזמנות שלי
                    </Link>
                    <form action={logoutAction}>
                      <button role="menuitem">יציאה</button>
                    </form>
                  </div>
                )}
              </div>
              {props.onCart ? (
                <button className="tb-ico cart-btn" aria-label={`העגלה: ${n} קרטונים`} onClick={props.onCart}>
                  <Svg html={ICON.bag} />
                  {n > 0 && <span className="badge">{n}</span>}
                </button>
              ) : (
                <Link className="tb-ico cart-btn" aria-label={`העגלה: ${n} קרטונים`} href="/?cart=1">
                  <Svg html={ICON.bag} />
                  {n > 0 && <span className="badge">{n}</span>}
                </Link>
              )}
            </>
          )}
        </div>
      </div>
      {props.cats && (
        <div className={`catnav ${props.q ? 'open' : ''}`}>
          <div className="catnav-in">
            <nav aria-label="קטגוריות">
              <button className="cn-link" aria-current={!props.openCat ? 'true' : undefined} onClick={() => props.onCat?.(null)}>
                הכל
              </button>
              {props.cats.map((c) => (
                <button key={c} className="cn-link" aria-current={props.openCat === c ? 'true' : undefined} onClick={() => props.onCat?.(c)}>
                  {c}
                </button>
              ))}
            </nav>
            <label className="hsearch">
              <span className="sr">חיפוש מנה</span>
              <Svg html={ICON.search} />
              <input type="search" placeholder="חיפוש מנה או מק״ט" value={props.q || ''} onChange={(e) => props.onQ?.(e.target.value)} />
            </label>
          </div>
        </div>
      )}
      {menu && props.cats && (
        <nav className="menu-panel" aria-label="תפריט ראשי" ref={menuRef}>
          {props.cats.map((c) => (
            <button key={c} onClick={() => (props.onCat?.(c), setMenu(false))}>
              {c}
            </button>
          ))}
          <Link href="/orders">ההזמנות שלי</Link>
        </nav>
      )}
    </header>
  );
}
