import { requireStaff } from '@/lib/auth';
import { logoutAction } from '@/app/actions/auth';
import AdminNav from './AdminNav';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireStaff();
  return (
    <>
      <header className="topbar dark no-print">
        <div className="topbar-in">
          <div className="tb-side">
            <AdminNav isAdmin={u.role === 'ADMIN'} />
          </div>
          <a className="brand-c" href="/admin" aria-label="סבתא מסעודי, ניהול">
            <span className="logo" aria-hidden="true" />
            <span className="brand-name">סבתא מסעודי</span>
            <small>— ניהול —</small>
          </a>
          <div className="tb-side end">
            <form action={logoutAction} className="inline-form">
              <span className="muted">{u.name}</span>
              <button className="btn-ghost sm">יציאה</button>
            </form>
          </div>
        </div>
      </header>
      <main id="main" className="adm-wrap">
        {children}
      </main>
    </>
  );
}
