import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import LoginForm from './LoginForm';

export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const u = await currentUser();
  if (u) redirect(u.role === 'CUSTOMER' ? '/' : '/admin');
  const { e } = await searchParams;
  return (
    <>
      <header className="topbar dark">
        <div className="topbar-in">
          <span />
          <a className="brand-c" href="/" aria-label="סבתא מסעודי">
            <span className="logo" aria-hidden="true" />
            <span className="brand-name">סבתא מסעודי</span>
            <small>— אוכל ביתי לעסקים —</small>
          </a>
          <span />
        </div>
      </header>
      <main id="main" className="page flow login page-narrow">
        <h1>כניסה</h1>
        <p className="lede">נשלח קוד חד־פעמי למייל הרשום אצלנו. אין סיסמה לזכור.</p>
        <LoginForm notice={e === 'nocustomer' ? 'המשתמש עוד לא משויך לעסק. נא לפנות אלינו.' : undefined} />
        <p className="hint">עסק שעוד לא פתח חשבון? נשמח לשמוע מכם ולפתוח חשבון.</p>
      </main>
    </>
  );
}
