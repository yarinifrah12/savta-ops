'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export const FACTORY_LINKS: [string, string][] = [
  ['/factory/cpet', 'תחנת CPET'],
  ['/factory/pick', 'ליקוט'],
  ['/check', 'בדיקת יציאה'],
];

export default function FactoryNav() {
  const path = usePathname();
  return (
    <nav className="adm-nav no-print" aria-label="מפעל">
      {FACTORY_LINKS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path.startsWith(href) ? 'page' : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
