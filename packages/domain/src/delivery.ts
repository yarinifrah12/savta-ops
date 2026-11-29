/** Delivery-date rules from the approved defaults and the catalog notes. All values come from settings. */
export interface DeliverySettings {
  /** 0 = Sunday ... 6 = Saturday */
  deliveryWeekdays: number[];
  cutoffHour: number; // orders until this hour (Israel time) count for the same day
  leadDays: number; // days between order day and earliest delivery
  noHighSensitivityOnWeekdays: number[];
}

export const DEFAULT_DELIVERY_SETTINGS: DeliverySettings = {
  deliveryWeekdays: [0, 2, 4], // "ההפצה 3 ימים בשבוע" - which days is configurable; placeholder until confirmed
  cutoffHour: 12,
  leadDays: 7, // owner 2026-11-09: "אספקה שבוע מראש"
  noHighSensitivityOnWeekdays: [0], // "יום א' אין הזמנות מרגישות גבוהה"
};

function addDays(d: Date, n: number): Date {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  x.setUTCDate(x.getUTCDate() + n);
  return x;
}

export function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Next N delivery dates available for an order placed at `now` (local Israel wall-clock passed as hour + date).
 * `nowLocal` is a Date whose UTC fields hold the Israel local date/time.
 */
export function availableDeliveryDates(nowLocal: Date, s: DeliverySettings, count = 6): string[] {
  const afterCutoff = nowLocal.getUTCHours() >= s.cutoffHour;
  let d = addDays(nowLocal, s.leadDays + (afterCutoff ? 1 : 0));
  const out: string[] = [];
  for (let i = 0; i < 60 && out.length < count; i++, d = addDays(d, 1)) {
    if (s.deliveryWeekdays.includes(d.getUTCDay())) out.push(toIsoDate(d));
  }
  return out;
}

export function weekdayOf(isoDate: string): number {
  return new Date(`${isoDate}T00:00:00Z`).getUTCDay();
}
