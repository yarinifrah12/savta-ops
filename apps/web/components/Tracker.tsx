import { CUSTOMER_STAGES } from '@/lib/orders';

export default function Tracker({ stage }: { stage: number }) {
  return (
    <div className="tracker" data-testid="order-status">
      {CUSTOMER_STAGES.map((s, i) => (
        <div key={s} className={`step ${i <= stage ? 'done' : ''} ${i === stage ? 'now' : ''}`}>
          <i />
          {s}
        </div>
      ))}
    </div>
  );
}
