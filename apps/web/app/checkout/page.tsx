import { requireCustomer } from '@/lib/auth';
import { db } from '@/lib/db';
import { deliveryDates, WINDOWS } from '@/lib/orders';
import Checkout from '@/components/Checkout';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage() {
  const u = await requireCustomer();
  const [sites, products] = await Promise.all([
    db.site.findMany({ where: { customerId: u.customerId, active: true }, orderBy: { name: 'asc' } }),
    db.product.findMany({ where: { active: true }, select: { id: true, sku: true, name: true, sensitivity: true } }),
  ]);
  return (
    <Checkout
      userId={u.id}
      customerName={u.customer?.name || u.name}
      me={{ name: u.name, phone: u.phone || '', email: u.email }}
      sites={sites.map((s) => ({ id: s.id, name: s.name, address: `${s.address}, ${s.city}`, note: s.note }))}
      dates={deliveryDates(9)}
      windows={[...WINDOWS]}
      products={products}
    />
  );
}
