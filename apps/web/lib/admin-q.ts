import 'server-only';
import { db } from './db';
import { isoOf, israelNow } from './orders';

/** Delivery days that have orders, from today on, plus the chosen one. */
export async function orderDays(): Promise<string[]> {
  const now = israelNow();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const rows = await db.order.groupBy({ by: ['deliveryDate'], where: { deliveryDate: { gte: today } }, orderBy: { deliveryDate: 'asc' } });
  return rows.map((r) => isoOf(r.deliveryDate));
}
export const validIso = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);

export type StickerSettings = { w: number; h: number; unit: 'cartons' | 'trays'; bsd: boolean; barcode: boolean; sheet: 'roll' | 'a4' };
export const STICKER_DEFAULTS: StickerSettings = { w: 50, h: 30, unit: 'cartons', bsd: true, barcode: true, sheet: 'roll' };

export async function stickerSettings(): Promise<StickerSettings> {
  const row = await db.setting.findUnique({ where: { key: 'stickers' } });
  if (!row) return STICKER_DEFAULTS;
  try {
    return { ...STICKER_DEFAULTS, ...(JSON.parse(row.value) as Partial<StickerSettings>) };
  } catch {
    return STICKER_DEFAULTS;
  }
}
