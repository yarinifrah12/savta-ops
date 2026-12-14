import Link from 'next/link';

export const weekday = (iso: string) => new Intl.DateTimeFormat('he-IL', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
export const dayMonth = (iso: string) => `${Number(iso.slice(8))}.${Number(iso.slice(5, 7))}`;

/** Delivery days as buttons (one click, no "show"), each with its order count. */
export default function DayStrip({
  list,
  info,
  day,
  base,
}: {
  list: string[];
  info: Record<string, { n: number; pending: number; urgent?: boolean }>;
  day?: string;
  base: string;
}) {
  if (list.length === 0) return null;
  return (
    <div className="day-strip no-print" role="list" aria-label="ימי אספקה">
      {list.map((x) => {
        const i = info[x];
        return (
          <Link
            key={x}
            role="listitem"
            className={`day-chip${i?.urgent ? ' urgent' : ''}`}
            href={`${base}?d=${x}`}
            aria-current={x === day ? 'true' : undefined}
          >
            <small>{weekday(x)}</small>
            <b className="num">{dayMonth(x)}</b>
            <span className={`cnt${i?.pending ? ' warn' : ''}`}>
              {i ? `${i.n} הזמנות` : 'אין הזמנות'}
              {i?.pending ? ` · ${i.pending} ממתינות` : ''}
            </span>
            {i?.urgent && <span className="urgent-tag">לאשר דחוף</span>}
          </Link>
        );
      })}
    </div>
  );
}
