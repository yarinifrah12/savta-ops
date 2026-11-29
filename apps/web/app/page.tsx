import { Suspense } from 'react';
import { requireCustomer } from '@/lib/auth';
import { db } from '@/lib/db';
import Shop from '@/components/Shop';

export const dynamic = 'force-dynamic';

export default async function ShopPage() {
  const u = await requireCustomer();
  const [products, favs, recentLines] = await Promise.all([
    db.product.findMany({
      where: { active: true },
      orderBy: [{ sort: 'asc' }, { sku: 'asc' }],
      select: { id: true, sku: true, name: true, desc: true, category: true, sensitivity: true, photo: true },
    }),
    db.favorite.findMany({ where: { userId: u.id }, select: { productId: true } }),
    db.orderLine.findMany({
      where: { order: { customerId: u.customerId } },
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
