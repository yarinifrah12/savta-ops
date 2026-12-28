import { requireStaff } from '@/lib/auth';
import { db } from '@/lib/db';
import InviteLink from '@/components/InviteLink';
import { addUser, toggleUser } from '@/app/actions/admin';

export default async function Staff({ searchParams }: { searchParams: Promise<{ e?: string; invite?: string }> }) {
  const me = await requireStaff(true);
  const { e, invite } = await searchParams;
  const list = await db.user.findMany({ where: { role: { in: ['STAFF', 'ADMIN', 'CHECKER', 'DRIVER'] } }, orderBy: { name: 'asc' } });
  return (
    <>
      <h1>צוות</h1>
      <p className="muted">"צוות" רואה הזמנות ודוח ייצור. "מנהל" גם מנהל לקוחות, קטלוג וצוות. "בודק יציאה" רואה רק את מסך בדיקת היציאה. בהוספה נשלח לעובד מייל לבחירת סיסמה.</p>
        {invite === 'sent' && <p className="form-msg" role="status">המשתמש נוסף, ונשלח אליו מייל עם קישור לבחירת סיסמה.</p>}
        {invite === 'nomail' && <p className="form-msg err" role="status">המשתמש נוסף, אבל המייל לא נשלח. אפשר ללחוץ "שליחת הזמנה שוב" ולשלוח את הקישור ידנית.</p>}
      {e === 'exists' && <p className="form-msg err">המייל הזה כבר רשום במערכת.</p>}
      <table className="adm-table">
        <tbody>
          {list.map((u) => (
            <tr key={u.id}>
              <td>{u.name}</td>
              <td dir="ltr" style={{ textAlign: 'right' }}>
                {u.email}
              </td>
              <td>{u.role === 'ADMIN' ? 'מנהל' : u.role === 'CHECKER' ? 'בודק יציאה' : u.role === 'DRIVER' ? 'נהג' : 'צוות'}</td>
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
                {u.id !== me.id && (
                  <form action={toggleUser}>
                    <input type="hidden" name="userId" value={u.id} />
                    <button className="btn-ghost sm">{u.active ? 'השבתה' : 'הפעלה'}</button>
                  </form>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form action={addUser} className="card-box inline-form" style={{ marginTop: 18 }}>
        <div className="fld">
          <label htmlFor="sn">שם</label>
          <input id="sn" name="name" required minLength={2} />
        </div>
        <div className="fld">
          <label htmlFor="se">מייל</label>
          <input id="se" name="email" type="email" required dir="ltr" />
        </div>
        <div className="fld">
          <label htmlFor="sr">תפקיד</label>
          <select id="sr" name="role" defaultValue="STAFF">
            <option value="STAFF">צוות</option>
            <option value="ADMIN">מנהל</option>
            <option value="CHECKER">בודק יציאה (רק מסך בדיקת יציאה)</option>
            <option value="DRIVER">נהג (רק מסך הנהג: סימון "בדרך")</option>
          </select>
        </div>
        <button className="btn">הוספה</button>
      </form>
    </>
  );
}
