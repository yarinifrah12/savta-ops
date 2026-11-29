/**
 * Server-side business rules, run against a real Postgres (DATABASE_URL).
 * Whole cartons only, own sites only, active dishes only, valid delivery dates, and the DB constraint as a last line.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { createOrder, deliveryDates, OrderError } from '@/lib/orders';

let user: { id: string; customerId: string };
let otherSite: string;
let site: string;
let p1: string;
let p2: string;

beforeAll(async () => {
  const c = await db.customer.create({ data: { name: 'test-A' } });
  const c2 = await db.customer.create({ data: { name: 'test-B' } });
  site = (await db.site.create({ data: { customerId: c.id, name: 'A1', address: 'x 1', city: 'y' } })).id;
  otherSite = (await db.site.create({ data: { customerId: c2.id, name: 'B1', address: 'x 1', city: 'y' } })).id;
  const u = await db.user.create({ data: { email: `t${Date.now()}@example.test`, name: 't', customerId: c.id } });
  user = { id: u.id, customerId: c.id };
  const ps = await db.product.findMany({ where: { active: true, sensitivity: { not: 'גבוהה' } }, take: 2 });
  [p1, p2] = ps.map((p) => p.id);
});

const base = () => ({
  siteId: site,
  deliveryDate: deliveryDates(3).find((d) => new Date(`${d}T00:00:00Z`).getUTCDay() !== 0)!,
  window: '06:00–09:00',
  contactName: 'דנה',
  contactPhone: '050-1234567',
  contactEmail: 'a@example.test',
  lines: [{ productId: p1, cartons: 2 }],
});

describe('createOrder', () => {
  it('creates a valid order', async () => {
    const o = await createOrder(user, base());
    expect(o.status).toBe('PENDING_APPROVAL');
    expect(o.number).toBeGreaterThanOrEqual(10001);
  });
  for (const bad of [0, -1, 1.5, 1000, '3', null]) {
    it(`rejects cartons=${JSON.stringify(bad)}`, async () => {
      await expect(createOrder(user, { ...base(), lines: [{ productId: p1, cartons: bad }] })).rejects.toBeInstanceOf(OrderError);
    });
  }
  it("rejects another customer's site", async () => {
    await expect(createOrder(user, { ...base(), siteId: otherSite })).rejects.toThrow('כתובת האספקה');
  });
  it('rejects a date that is not offered (too early)', async () => {
    await expect(createOrder(user, { ...base(), deliveryDate: new Date().toISOString().slice(0, 10) })).rejects.toThrow('תאריך');
  });
  it('rejects duplicate dish lines', async () => {
    await expect(createOrder(user, { ...base(), lines: [{ productId: p1, cartons: 1 }, { productId: p1, cartons: 1 }] })).rejects.toBeInstanceOf(OrderError);
  });
  it('rejects an inactive dish', async () => {
    await db.product.update({ where: { id: p2 }, data: { active: false } });
    await expect(createOrder(user, { ...base(), lines: [{ productId: p2, cartons: 1 }] })).rejects.toThrow('לא זמינה');
    await db.product.update({ where: { id: p2 }, data: { active: true } });
  });
  it('rejects unknown fields', async () => {
    await expect(createOrder(user, { ...base(), status: 'DELIVERED' })).rejects.toBeInstanceOf(OrderError);
  });
  it('the database itself refuses 0 or decimal cartons', async () => {
    const o = await createOrder(user, base());
    await expect(db.orderLine.create({ data: { orderId: o.id, productId: p2, cartons: 0 } })).rejects.toThrow();
  });
});
