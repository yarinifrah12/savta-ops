import { requireDriver } from '@/lib/auth';
import { logoutAction } from '@/app/actions/auth';

export const dynamic = 'force-dynamic';

/** Driver screen: phone-first, one job, marking collected orders as on the way. */
export default async function DriverLayout({ children }: { children: React.ReactNode }) {
  const u = await requireDriver();
  return (
    <>
      <header className="adm-hdr no-print">
        <div className="adm-hdr-in">
          <a className="adm-brand" href="/driver" aria-label="סבתא מסעודי, נהג">
            <span className="logo" aria-hidden="true" />
            <span className="brand-name">סבתא מסעודי</span>
            <small>נהג</small>
          </a>
          <span />
          <form action={logoutAction} className="adm-user">
            {u.role !== 'DRIVER' && (
              <a className="btn-ghost sm" href="/admin/dashboard">
                לניהול
              </a>
            )}
            <span className="muted">{u.name}</span>
            <button className="btn-ghost sm">יציאה</button>
          </form>
        </div>
      </header>
      <main id="main" className="adm-wrap drv">
        {children}
      </main>
    </>
  );
}
