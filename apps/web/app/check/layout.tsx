import { requireChecker } from '@/lib/auth';
import { logoutAction } from '@/app/actions/auth';
import FactoryNav from '@/app/factory/FactoryNav';

export const dynamic = 'force-dynamic';

/** Exit-check station: used by checkers (only this screen), staff and admins. */
export default async function CheckLayout({ children }: { children: React.ReactNode }) {
  const u = await requireChecker();
  return (
    <>
      <header className="topbar dark no-print">
        <div className="topbar-in">
          <div className="tb-side">{u.role !== 'CHECKER' && <a href="/admin/dashboard">לניהול</a>}</div>
          <a className="brand-c" href="/check" aria-label="סבתא מסעודי, בדיקת יציאה">
            <span className="logo" aria-hidden="true" />
            <span className="brand-name">סבתא מסעודי</span>
            <small>— בדיקת יציאה —</small>
          </a>
          <div className="tb-side end">
            <form action={logoutAction} className="inline-form">
              <span className="muted">{u.name}</span>
              <button className="btn-ghost sm">יציאה</button>
            </form>
          </div>
        </div>
        <FactoryNav />
      </header>
      <main id="main" className="adm-wrap">
        {children}
      </main>
    </>
  );
}
