import Link from 'next/link';

/** The two ways to look at orders, as one switch at the top of both screens. */
export default function OrdersTabs({ active }: { active: 'day' | 'all' }) {
  return (
    <nav className="seg" aria-label="תצוגת הזמנות">
      <Link href="/admin" aria-current={active === 'day' ? 'page' : undefined}>
        לפי יום אספקה
      </Link>
      <Link href="/admin/orders" aria-current={active === 'all' ? 'page' : undefined}>
        כל ההזמנות וסינון
      </Link>
    </nav>
  );
}
