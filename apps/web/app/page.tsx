import { Suspense } from 'react';
import { currentUser } from '@/lib/auth';
import { db } from '@/lib/db';
import Shop from '@/components/Shop';

export const dynamic = 'force-dynamic';

export default async function ShopPage() {
  // owner (2026-12-09): anyone may look at the catalog; ordering needs a customer sign-in
  const u = await currentUser();
  const isCustomer = !!u && u.role === 'CUSTOMER' && !!u.customerId;
  if (!isCustomer) {
    const products = await db.product.findMany({
      where: { active: true },
      orderBy: [{ sort: 'asc' }, { sku: 'asc' }],
      select: { id: true, sku: true, name: true, desc: true, category: true, sensitivity: true, photo: true },
    });
    return (
      <Suspense>
        <Shop userId="guest" customerName="" products={products} favs={[]} recent={[]} guest={{ staff: !!u }} />
      </Suspense>
    );
  }
  const [products, favs, recentLines] = await Promise.all([
    db.product.findMany({
      where: { active: true },
      orderBy: [{ sort: 'asc' }, { sku: 'asc' }],
      select: { id: true, sku: true, name: true, desc: true, category: true, sensitivity: true, photo: true },
    }),
    db.favorite.findMany({ where: { userId: u.id }, select: { productId: true } }),
    db.orderLine.findMany({
      where: { order: { customerId: u.customerId! } },
      orderBy: { order: { createdAt: 'desc' } },
      take: 60,
      select: { productId: true },
    }),
  ]);
  const recent = [...new Set(recentLines.map((l) => l.productId))].slice(0, 8);
  return (
    <Suspense>
      <Shop userId={u.id} customerName={u.customer?.name || u.name} products={products} favs={favs.map((f) => f.productId)} recent={recent} />
    </Suspense>
  );
}
