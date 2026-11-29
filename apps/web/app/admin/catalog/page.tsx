import { requireStaff } from '@/lib/auth';
import { db } from '@/lib/db';
import { toggleProduct } from '@/app/actions/admin';

export default async function Catalog() {
  await requireStaff(true);
  const list = await db.product.findMany({ orderBy: [{ sort: 'asc' }, { sku: 'asc' }] });
  return (
    <>
      <h1>קטלוג ({list.length} מנות)</h1>
      <p className="muted">מנה מושבתת לא מוצגת ללקוחות ולא ניתן להזמין אותה.</p>
      <table className="adm-table">
        <thead>
          <tr>
            <th>מק״ט</th>
            <th>מנה</th>
            <th>קטגוריה</th>
            <th>רגישות</th>
            <th>משקל לחמגשית</th>
            <th>מצב</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id}>
              <td>{p.sku}</td>
              <td>{p.name}</td>
              <td>{p.category}</td>
              <td>{p.sensitivity}</td>
              <td>{Number(p.trayKg)} ק״ג</td>
              <td>{p.active ? 'בחנות' : 'מושבתת'}</td>
              <td>
                <form action={toggleProduct}>
                  <input type="hidden" name="productId" value={p.id} />
                  <button className="btn-ghost sm">{p.active ? 'השבתה' : 'החזרה לחנות'}</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
