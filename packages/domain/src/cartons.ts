/**
 * Carton rules: the business rule that governs the whole system.
 * A customer orders whole cartons only. 1 carton = 4 trays x 2 kg = 8 kg net, one product per carton.
 * Trays and kilograms are always derived, never entered.
 */
export const TRAYS_PER_CARTON = 4;
export const KG_PER_TRAY = 2;
export const KG_PER_CARTON = TRAYS_PER_CARTON * KG_PER_TRAY; // 8
export const MAX_CARTONS_PER_LINE = 999;

export class CartonQuantityError extends Error {
  constructor(public readonly value: unknown) {
    super(`carton_quantity must be a whole number between 1 and ${MAX_CARTONS_PER_LINE}`);
    this.name = 'CartonQuantityError';
  }
}

/** True only for an integer number of cartons within 1..MAX. Rejects 0, negatives, decimals, NaN, strings. */
export function isValidCartonQuantity(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_CARTONS_PER_LINE
  );
}

export function assertCartonQuantity(value: unknown): number {
  if (!isValidCartonQuantity(value)) throw new CartonQuantityError(value);
  return value;
}

export interface CartonMath {
  cartons: number;
  trays: number;
  netWeightKg: number;
}

export function cartonMath(cartons: number): CartonMath {
  assertCartonQuantity(cartons);
  return {
    cartons,
    trays: cartons * TRAYS_PER_CARTON,
    netWeightKg: cartons * KG_PER_CARTON,
  };
}

/** Sum of several lines (each already validated). Works with zero lines. */
export function totalsOf(cartonsPerLine: number[]): CartonMath {
  const cartons = cartonsPerLine.reduce((s, c) => s + assertCartonQuantity(c), 0);
  return { cartons, trays: cartons * TRAYS_PER_CARTON, netWeightKg: cartons * KG_PER_CARTON };
}

/** Price in agorot (integer) for N cartons, or null when the product has no carton price. */
export function linePriceAgorot(cartons: number, unitPriceAgorot: number | null): number | null {
  assertCartonQuantity(cartons);
  if (unitPriceAgorot === null) return null;
  if (!Number.isInteger(unitPriceAgorot) || unitPriceAgorot < 0) throw new Error('unit price must be whole agorot >= 0');
  return cartons * unitPriceAgorot;
}

/** Hebrew read-only line shown under every carton stepper, e.g. "3 קרטונים · 12 חמגשיות · 24 ק״ג". */
export function cartonMathLabel(cartons: number): string {
  const m = cartonMath(cartons);
  const cartonWord = m.cartons === 1 ? 'קרטון' : 'קרטונים';
  return `${m.cartons} ${cartonWord} · ${m.trays} חמגשיות · ${m.netWeightKg} ק״ג`;
}

export const CARTON_CONTENT_LABEL = 'קרטון מכיל 4 חמגשיות × 2 ק״ג | סה״כ 8 ק״ג';
