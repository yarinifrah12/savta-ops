import { requireChecker } from '@/lib/auth';
import { logoutAction } from '@/app/actions/auth';
import FactoryNav from './FactoryNav';

export const dynamic = 'force-dynamic';

/** Factory floor screens: CPET station and picking. Used by checkers, staff and admins. */
export default async function FactoryLayout({ children }: { children: React.ReactNode }) {
  const u = await requireChecker();
  return (
    <>
      <header className="topbar dark no-print">
        <div className="topbar-in">
          <div className="tb-side">{u.role !== 'CHECKER' && <a href="/admin/dashboard">לניהול</a>}</div>
          <a className="brand-c" href="/factory/cpet" aria-label="סבתא מסעודי, מפעל">
            <span className="logo" aria-hidden="true" />
            <span className="brand-name">סבתא מסעודי</span>
            <small>— מפעל —</small>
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
