import { notFound } from 'next/navigation';
import { requireStaff } from '@/lib/auth';
import { db } from '@/lib/db';
import InviteLink from '@/components/InviteLink';
import { addSite, addUser, toggleCustomerCodes, toggleSite, toggleUser } from '@/app/actions/admin';

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string; invite?: string }> }) {
  await requireStaff(true);
  const { id } = await params;
  const { e, invite } = await searchParams;
  const c = await db.customer.findUnique({ where: { id }, include: { sites: { orderBy: { name: 'asc' } }, users: { orderBy: { name: 'asc' } } } });
  if (!c) notFound();
  return (
    <>
      <h1>{c.name}</h1>
      <form action={toggleCustomerCodes} className="card-box inline-form" style={{ marginBottom: 14 }}>
        <input type="hidden" name="customerId" value={c.id} />
        <span>
          קודי פריט של יוחננוף בתעודת המשלוח: <b>{c.yochananofCodes ? 'מודפסים' : 'לא מודפסים'}</b>
        </span>
        <button className="btn-ghost sm">{c.yochananofCodes ? 'הפסקה' : 'הדפסה'}</button>
      </form>
      <section className="stack">
        <h2>משתמשים שיכולים להזמין</h2>
        <p className="muted">כשמוסיפים משתמש, נשלח אליו מייל עם קישור לבחירת סיסמה. המשתמש בוחר אותה בעצמו, ואף אחד אחר לא רואה אותה.</p>
        {invite === 'sent' && <p className="form-msg" role="status">המשתמש נוסף, ונשלח אליו מייל עם קישור לבחירת סיסמה.</p>}
        {invite === 'nomail' && <p className="form-msg err" role="status">המשתמש נוסף, אבל המייל לא נשלח. אפשר ללחוץ "שליחת הזמנה שוב" ולשלוח את הקישור ידנית.</p>}
        {e === 'exists' && <p className="form-msg err">המייל הזה כבר רשום במערכת.</p>}
        <table className="adm-table">
          <tbody>
            {c.users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td dir="ltr" style={{ textAlign: 'right' }}>
                  {u.email}
                </td>
                <td dir="ltr" style={{ textAlign: 'right' }}>
                  {u.phone}
                </td>
                <td>
                  {!u.active ? 'מושבת' : u.passwordHash ? 'פעיל' : 'ממתין להפעלה'}
                  {u.active && u.inviteExpires && u.inviteExpires > new Date() && (
                    <div className="muted" style={{ fontSize: 13 }}>
                      יש קישור פעיל עד {new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' }).format(u.inviteExpires)}. לחיצה על הכפתור תציג שוב את אותו קישור.
                    </div>
                  )}
                </td>
                <td>{u.active && <InviteLink userId={u.id} hasPassword={!!u.passwordHash} phone={u.phone} />}</td>
                <td>
                  <form action={toggleUser}>
                    <input type="hidden" name="userId" value={u.id} />
                    <button className="btn-ghost sm">{u.active ? 'השבתה' : 'הפעלה'}</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form action={addUser} className="card-box inline-form">
          <input type="hidden" name="customerId" value={c.id} />
          <div className="fld">
            <label htmlFor="un">שם</label>
            <input id="un" name="name" required minLength={2} />
          </div>
          <div className="fld">
            <label htmlFor="ue">מייל</label>
            <input id="ue" name="email" type="email" required dir="ltr" />
          </div>
          <div className="fld">
            <label htmlFor="up">טלפון (לא חובה)</label>
            <input id="up" name="phone" type="tel" dir="ltr" />
          </div>
          <button className="btn">הוספת משתמש</button>
        </form>

        <h2>כתובות אספקה</h2>
        <table className="adm-table">
          <tbody>
            {c.sites.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td>
                <td>
                  {s.address}, {s.city}
                </td>
                <td>{s.note}</td>
                <td>{s.active ? 'פעילה' : 'מושבתת'}</td>
                <td>
                  <form action={toggleSite}>
                    <input type="hidden" name="siteId" value={s.id} />
                    <button className="btn-ghost sm">{s.active ? 'השבתה' : 'הפעלה'}</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form action={addSite} className="card-box inline-form">
          <input type="hidden" name="customerId" value={c.id} />
          <div className="fld">
            <label htmlFor="sn">שם הסניף</label>
            <input id="sn" name="name" required minLength={2} />
          </div>
          <div className="fld">
            <label htmlFor="sa">רחוב ומספר</label>
            <input id="sa" name="address" required minLength={3} />
          </div>
          <div className="fld">
            <label htmlFor="sc">עיר</label>
            <input id="sc" name="city" required minLength={2} />
          </div>
          <div className="fld">
            <label htmlFor="so">הערות לפריקה</label>
            <input id="so" name="note" />
          </div>
          <button className="btn">הוספת כתובת</button>
        </form>
      </section>
    </>
  );
}
