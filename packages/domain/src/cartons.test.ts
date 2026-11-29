import { describe, expect, it } from 'vitest';
import {
  cartonMath, totalsOf, isValidCartonQuantity, cartonMathLabel, linePriceAgorot,
  saveOrderSchema, canTransition, customerStageIndex, availableDeliveryDates, DEFAULT_DELIVERY_SETTINGS,
} from './index';

describe('carton math', () => {
  it('1 carton = 4 trays = 8 kg', () => {
    expect(cartonMath(1)).toEqual({ cartons: 1, trays: 4, netWeightKg: 8 });
  });
  it('3 cartons = 12 trays = 24 kg', () => {
    expect(cartonMath(3)).toEqual({ cartons: 3, trays: 12, netWeightKg: 24 });
    expect(cartonMathLabel(3)).toBe('3 קרטונים · 12 חמגשיות · 24 ק״ג');
  });
  it('spec example: 5 couscous + 3 meatballs + 2 rice = 10 cartons, 40 trays, 80 kg', () => {
    expect(totalsOf([5, 3, 2])).toEqual({ cartons: 10, trays: 40, netWeightKg: 80 });
  });
  it.each([0, -1, 1.5, 0.5, NaN, Infinity, 1000, '3', null, undefined])('rejects %s', (v) => {
    expect(isValidCartonQuantity(v)).toBe(false);
  });
  it('prices in whole agorot, null when no price', () => {
    expect(linePriceAgorot(3, 12550)).toBe(37650);
    expect(linePriceAgorot(3, null)).toBeNull();
  });
});

describe('order schema', () => {
  const pid = '6f1c1c1e-7a0b-4c55-8c3e-1a2b3c4d5e6f';
  it('accepts whole cartons', () => {
    expect(saveOrderSchema.safeParse({ lines: [{ productId: pid, cartonQuantity: 2 }] }).success).toBe(true);
  });
  it.each([0, -2, 2.5, '2'])('refuses cartonQuantity %s', (q) => {
    expect(saveOrderSchema.safeParse({ lines: [{ productId: pid, cartonQuantity: q }] }).success).toBe(false);
  });
  it('refuses kg or trays fields', () => {
    expect(saveOrderSchema.safeParse({ lines: [{ productId: pid, cartonQuantity: 1, weightKg: 8 }] }).success).toBe(false);
  });
  it('refuses the same product twice', () => {
    const r = saveOrderSchema.safeParse({ lines: [{ productId: pid, cartonQuantity: 1 }, { productId: pid, cartonQuantity: 2 }] });
    expect(r.success).toBe(false);
  });
});

describe('workflow', () => {
  it('cannot skip approval', () => {
    expect(canTransition('PENDING_APPROVAL', 'RECEIVED_BY_OPS')).toBe(false);
    expect(canTransition('PENDING_APPROVAL', 'APPROVED')).toBe(true);
  });
  it('cannot load without QC', () => {
    expect(canTransition('PACKING', 'LOADED')).toBe(false);
  });
  it('maps to 5 customer stages', () => {
    expect(customerStageIndex('PENDING_APPROVAL')).toBe(0);
    expect(customerStageIndex('IN_PRODUCTION')).toBe(2);
    expect(customerStageIndex('COMPLETED')).toBe(4);
  });
});

describe('delivery dates', () => {
  it('respects lead days, cutoff and delivery weekdays', () => {
    // Wednesday 2026-11-04 10:00 local, lead 7 (a week ahead) -> earliest Wed 11th; delivery days Sun/Tue/Thu
    const dates = availableDeliveryDates(new Date(Date.UTC(2026, 10, 4, 10)), DEFAULT_DELIVERY_SETTINGS, 3);
    expect(dates).toEqual(['2026-11-12', '2026-11-15', '2026-11-17']);
  });
});
