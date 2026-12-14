import { requireStaff } from '@/lib/auth';
import { logoutAction } from '@/app/actions/auth';
import AdminNav from './AdminNav';
import { urgentPendingCount } from '@/lib/admin-q';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireStaff();
  return (
    <>
      <header className="adm-hdr no-print">
        <div className="adm-hdr-in">
          <a className="adm-brand" href="/admin/dashboard" aria-label="סבתא מסעודי, ניהול">
            <span className="logo" aria-hidden="true" />
            <span className="brand-name">סבתא מסעודי</span>
            <small>ניהול</small>
          </a>
          <AdminNav isAdmin={u.role === 'ADMIN'} urgent={await urgentPendingCount()} />
          <form action={logoutAction} className="adm-user">
            <span className="muted" title={u.name}>
              {u.name}
            </span>
            <button className="btn-ghost sm">יציאה</button>
          </form>
        </div>
      </header>
      <main id="main" className="adm-wrap">
        {children}
      </main>
    </>
  );
}
