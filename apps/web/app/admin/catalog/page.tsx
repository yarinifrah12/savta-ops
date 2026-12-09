import { requireStaff } from '@/lib/auth';
import { db } from '@/lib/db';
import { setShelfLife, setYochananofCode, toggleProduct } from '@/app/actions/admin';

export default async function Catalog() {
  await requireStaff(true);
  const list = await db.product.findMany({ orderBy: [{ sort: 'asc' }, { sku: 'asc' }] });
  return (
    <>
      <h1>קטלוג ({list.length} מנות)</h1>
      <p className="muted">מנה מושבתת לא מוצגת ללקוחות ולא ניתן להזמין אותה. קוד יוחננוף נקלט מהרשימה שלכם; {list.filter((p) => !p.yochananofCode).length} מנות עדיין בלי קוד.</p>
      <table className="adm-table">
        <thead>
          <tr>
            <th>מק״ט</th>
            <th>מנה</th>
            <th>קטגוריה</th>
            <th>רגישות</th>
            <th>משקל לחמגשית</th>
            <th>קוד יוחננוף</th>
            <th>תוקף (ימים)</th>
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
              <td>
                <form action={setYochananofCode} className="inline-form">
                  <input type="hidden" name="productId" value={p.id} />
                  <label className="sr" htmlFor={`yc-${p.sku}`}>
                    קוד יוחננוף ל{p.name}
                  </label>
                  <input id={`yc-${p.sku}`} name="code" defaultValue={p.yochananofCode || ''} inputMode="numeric" pattern="\d{4,13}" dir="ltr" size={8} />
                  <button className="btn-ghost sm">שמירה</button>
                </form>
              </td>
              <td>
                <form action={setShelfLife} className="inline-form">
                  <input type="hidden" name="productId" value={p.id} />
                  <label className="sr" htmlFor={`sl-${p.sku}`}>
                    ימי תוקף ל{p.name}
                  </label>
                  <input id={`sl-${p.sku}`} name="days" type="number" min={1} max={365} defaultValue={p.shelfLifeDays ?? ''} dir="ltr" style={{ width: 70 }} />
                  <button className="btn-ghost sm">שמירה</button>
                </form>
              </td>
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
