import { inviteUser, PASSWORD_MIN } from '@/lib/auth';
import ActivateForm from './ActivateForm';

export const dynamic = 'force-dynamic';

export default async function Activate({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = '' } = await searchParams;
  const u = await inviteUser(t);
  return (
    <>
      <header className="topbar dark">
        <div className="topbar-in">
          <span />
          <span className="brand-c">
            <span className="logo" aria-hidden="true" />
            <span className="brand-name">סבתא מסעודי</span>
          </span>
          <span />
        </div>
      </header>
      <main id="main" className="page flow login page-narrow">
        <h1>הפעלת החשבון</h1>
        {u ? (
          <>
            <p className="lede">
              שלום {u.name}. שם המשתמש שלך: <b dir="ltr">{u.email}</b>. נא לבחור סיסמה (לפחות {PASSWORD_MIN} תווים).
            </p>
            <ActivateForm token={t} min={PASSWORD_MIN} email={u.email} />
          </>
        ) : (
          <p className="form-msg err">הקישור לא תקף, כבר נוצל, או שפג תוקפו. אפשר לבקש קישור חדש מהמנהל.</p>
        )}
      </main>
    </>
  );
}
