'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function AdminNav({ isAdmin, urgent = 0 }: { isAdmin: boolean; urgent?: number }) {
  const path = usePathname();
  const items: [string, string][] = [
    ['/admin/dashboard', 'מרכז שליטה'],
    ['/admin/orders', 'הזמנות'],
    ['/admin/production', 'דוח ייצור'],
    ['/factory/cpet', 'מפעל: CPET וליקוט'],
    ['/check', 'בדיקת יציאה'],
    ['/', 'תצוגת החנות'],
    ...(isAdmin
      ? ([
          ['/admin/customers', 'לקוחות'],
          ['/admin/catalog', 'קטלוג'],
          ['/admin/staff', 'צוות'],
        ] as [string, string][])
      : []),
  ];
  return (
    <nav className="adm-nav no-print" aria-label="ניהול">
      {items.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={
            (
              href === '/'
                ? false
                : href === '/admin/orders'
                  ? path === '/admin' || path.startsWith('/admin/orders')
                  : href === '/admin/production'
                    ? path.startsWith(href) || path.startsWith('/admin/stickers')
                    : path.startsWith(href)
            )
              ? 'page'
              : undefined
          }
        >
          {label}
          {href === '/admin/orders' && urgent > 0 && (
            <span className="nav-alert" title="הזמנות שלא אושרו וקרובות לאספקה" aria-label={`${urgent} הזמנות דחופות לאישור`}>
              {urgent}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
