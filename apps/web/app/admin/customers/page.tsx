import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { db } from '@/lib/db';
import { createCustomer } from '@/app/actions/admin';

export default async function Customers() {
  await requireStaff(true);
  const list = await db.customer.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { users: true, sites: true, orders: true } } } });
  return (
    <>
      <h1>לקוחות</h1>
      <form action={createCustomer} className="card-box inline-form" style={{ marginBottom: 18 }}>
        <div className="fld">
          <label htmlFor="cn">שם העסק</label>
          <input id="cn" name="name" required minLength={2} maxLength={120} />
        </div>
        <div className="fld">
          <label htmlFor="ct">ח.פ. / ע.מ. (לא חובה)</label>
          <input id="ct" name="taxId" maxLength={20} dir="ltr" />
        </div>
        <button className="btn">הוספת לקוח</button>
      </form>
      <table className="adm-table">
        <thead>
          <tr>
            <th>לקוח</th>
            <th>משתמשים</th>
            <th>כתובות</th>
            <th>הזמנות</th>
          </tr>
        </thead>
        <tbody>
          {list.map((c) => (
            <tr key={c.id}>
              <td>
                <Link href={`/admin/customers/${c.id}`}>{c.name}</Link>
              </td>
              <td>{c._count.users}</td>
              <td>{c._count.sites}</td>
              <td>{c._count.orders}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
