import Link from 'next/link';
import { requireCustomer } from '@/lib/auth';
import { db } from '@/lib/db';
import { customerStage, fmtDate, orderNo, STATUS_HE } from '@/lib/orders';
import CustomerShell from '@/components/CustomerShell';
import Tracker from '@/components/Tracker';

export const dynamic = 'force-dynamic';

export default async function OrdersPage() {
  const u = await requireCustomer();
  const orders = await db.order.findMany({
    where: { customerId: u.customerId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: { lines: true, site: true },
  });
  return (
    <CustomerShell userId={u.id} customerName={u.customer?.name || u.name} active="orders">
      <main id="main" className="page">
        <h1>ההזמנות שלי</h1>
        {orders.length === 0 ? (
          <div className="empty-state">
            <strong>עוד אין הזמנות</strong>
            <Link className="btn-link" href="/">
              לבחירת מנות
            </Link>
          </div>
        ) : (
          <div className="orders-list">
            {orders.map((o) => {
              const c = o.lines.reduce((s, l) => s + l.cartons, 0);
              return (
                <article key={o.id} className="order-row">
                  <Link className="or-head" href={`/orders/${o.id}`}>
                    <b>{orderNo(o.number)}</b>
                    <span className={`status ${o.status === 'CANCELLED' ? 'neutral' : ''}`}>
                      {o.cancelRequested && o.status !== 'CANCELLED' ? 'בקשת ביטול נשלחה' : STATUS_HE[o.status]}
                    </span>
                    <span>אספקה {fmtDate(o.deliveryDate)}</span>
                    <span>{c} קרטונים</span>
                  </Link>
                  {o.status !== 'CANCELLED' && o.status !== 'REJECTED' && <Tracker stage={customerStage(o.status)} />}
                </article>
              );
            })}
          </div>
        )}
      </main>
    </CustomerShell>
  );
}
