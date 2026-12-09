'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function AdminNav({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname();
  const items: [string, string][] = [
    ['/admin', 'הזמנות'],
    ['/admin/production', 'דוח ייצור'],
    ['/admin/stickers', 'מדבקות ייצור'],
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
        <Link key={href} href={href} aria-current={(href === '/' ? false : href === '/admin' ? path === href || path.startsWith('/admin/orders') : path.startsWith(href)) ? 'page' : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
