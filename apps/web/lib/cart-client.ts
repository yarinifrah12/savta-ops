'use client';
import { useSyncExternalStore } from 'react';

/**
 * The cart lives in the browser until the order is sent; the server re-checks everything on submit.
 * One cart per signed-in user (keyed by user id), so a shared computer does not mix carts.
 */
export type Delivery = { siteId: string; date: string; window: string; name: string; phone: string; email: string; note: string };
export type Cart = { lines: Record<string, number>; delivery: Delivery | null };

const EMPTY: Cart = { lines: {}, delivery: null };
let key = '';
let cache: Cart = EMPTY;
const subs = new Set<() => void>();

function load(): Cart {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return EMPTY;
    const c = JSON.parse(raw) as Cart;
    const lines: Record<string, number> = {};
    for (const [k, v] of Object.entries(c.lines || {})) if (Number.isInteger(v) && v >= 1 && v <= 999) lines[k] = v;
    return { lines, delivery: c.delivery || null };
  } catch {
    return EMPTY;
  }
}

export function initCart(userId: string) {
  const k = `sm-cart-${userId}`;
  if (k === key) return;
  key = k;
  cache = typeof window === 'undefined' ? EMPTY : load();
}

function save(next: Cart) {
  cache = next;
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    /* private mode: the cart still works for this visit */
  }
  subs.forEach((f) => f());
}

export const cart = {
  get: () => cache,
  set(productId: string, cartons: number) {
    const lines = { ...cache.lines };
    if (!Number.isFinite(cartons) || cartons < 1) delete lines[productId];
    else lines[productId] = Math.min(999, Math.floor(cartons));
    save({ ...cache, lines });
  },
  add(productId: string, n = 1) {
    cart.set(productId, (cache.lines[productId] || 0) + n);
  },
  setDelivery(d: Delivery) {
    save({ ...cache, delivery: d });
  },
  /** After an order is sent: empty the cart and forget the delivery date, so the next order's date is chosen again (owner, 2026-12-14). */
  clearLines() {
    save({ ...cache, lines: {}, delivery: cache.delivery ? { ...cache.delivery, date: '' } : cache.delivery });
  },
};

export function useCart(): Cart {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      const onStorage = (e: StorageEvent) => {
        if (e.key === key) {
          cache = load();
          f();
        }
      };
      window.addEventListener('storage', onStorage);
      return () => {
        subs.delete(f);
        window.removeEventListener('storage', onStorage);
      };
    },
    () => cache,
    () => EMPTY,
  );
}

export const cartonsOf = (c: Cart) => Object.values(c.lines).reduce((s, n) => s + n, 0);
export const mathLabel = (c: number) => `${c} ${c === 1 ? 'קרטון' : 'קרטונים'} · ${c * 4} חמגשיות · כ־${c * 8} ק״ג`;
