import { STATUS_HE } from '@/lib/orders';

const TONE: Record<string, string> = {
  PENDING_APPROVAL: 's-warning',
  APPROVED: 's-info',
  IN_PRODUCTION: 's-brand',
  READY_TO_SHIP: 's-brand',
  PACKED: 's-warning',
  IN_TRANSIT: 's-info',
  DELIVERED: 's-success',
  REJECTED: 's-danger',
  CANCELLED: 's-neutral',
};

/** Order status as a coloured pill; colour is never the only cue, the label is always written. */
export default function StatusPill({ status, closed, cancelReq }: { status: string; closed?: boolean; cancelReq?: boolean }) {
  return (
    <span className="pill-stack">
      <span className={`status ${closed ? 's-success' : TONE[status] || 's-neutral'}`}>{closed ? 'נסגרה' : STATUS_HE[status] || status}</span>
      {cancelReq && <span className="status s-danger">בקשת ביטול</span>}
    </span>
  );
}

/** Verb for the "move to the next status" button. */
export const NEXT_VERB: Record<string, string> = {
  APPROVED: 'אישור',
  IN_PRODUCTION: 'העברה לייצור',
  READY_TO_SHIP: 'מוכנה למשלוח',
  PACKED: 'נארזה',
  IN_TRANSIT: 'יצאה לדרך',
  DELIVERED: 'נמסרה',
};
