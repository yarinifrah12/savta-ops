/** Order workflow: 16 main statuses plus side statuses. Transitions are whitelisted; anything else is refused. */
export const ORDER_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'PENDING_APPROVAL',
  'APPROVED',
  'RECEIVED_BY_OPS',
  'PRODUCTION_PLANNING',
  'IN_PRODUCTION',
  'AWAITING_QC',
  'PACKING',
  'READY_TO_SHIP',
  'LOADED',
  'IN_TRANSIT',
  'DELIVERED',
  'SIGNED_NOTE_RECEIVED',
  'COMPLETED',
  'SENT_TO_BILLING',
  'REJECTED',
  'CANCELLED',
  'ON_HOLD',
  'EXCEPTION',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABEL_HE: Record<OrderStatus, string> = {
  DRAFT: 'טיוטה',
  SUBMITTED: 'הזמנה נשלחה',
  PENDING_APPROVAL: 'ממתינה לאישור',
  APPROVED: 'הזמנה אושרה',
  RECEIVED_BY_OPS: 'התקבלה לתפעול',
  PRODUCTION_PLANNING: 'בתכנון ייצור',
  IN_PRODUCTION: 'בייצור',
  AWAITING_QC: 'ממתינה לבקרת איכות',
  PACKING: 'באריזה',
  READY_TO_SHIP: 'מוכנה למשלוח',
  LOADED: 'הועמסה',
  IN_TRANSIT: 'בדרך אליך',
  DELIVERED: 'נמסרה',
  SIGNED_NOTE_RECEIVED: 'תעודה חתומה התקבלה',
  COMPLETED: 'הושלמה',
  SENT_TO_BILLING: 'הועברה לחיוב',
  REJECTED: 'נדחתה',
  CANCELLED: 'בוטלה',
  ON_HOLD: 'ממתינה לטיפול',
  EXCEPTION: 'חריגה',
};

/** Allowed manual/automatic transitions. Side statuses are reached through dedicated actions. */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['PENDING_APPROVAL'],
  PENDING_APPROVAL: ['APPROVED', 'REJECTED', 'CANCELLED', 'ON_HOLD'],
  APPROVED: ['RECEIVED_BY_OPS', 'CANCELLED', 'ON_HOLD'],
  RECEIVED_BY_OPS: ['PRODUCTION_PLANNING', 'CANCELLED', 'ON_HOLD'],
  PRODUCTION_PLANNING: ['IN_PRODUCTION', 'CANCELLED', 'ON_HOLD', 'EXCEPTION'],
  IN_PRODUCTION: ['PACKING', 'ON_HOLD', 'EXCEPTION'],
  PACKING: ['AWAITING_QC', 'ON_HOLD', 'EXCEPTION'],
  AWAITING_QC: ['READY_TO_SHIP', 'PACKING', 'EXCEPTION'],
  READY_TO_SHIP: ['LOADED', 'ON_HOLD', 'EXCEPTION'],
  LOADED: ['IN_TRANSIT', 'EXCEPTION'],
  IN_TRANSIT: ['DELIVERED', 'EXCEPTION'],
  DELIVERED: ['SIGNED_NOTE_RECEIVED', 'EXCEPTION'],
  SIGNED_NOTE_RECEIVED: ['COMPLETED', 'EXCEPTION'],
  COMPLETED: ['SENT_TO_BILLING'],
  SENT_TO_BILLING: [],
  REJECTED: [],
  CANCELLED: [],
  ON_HOLD: [],
  EXCEPTION: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** The simplified 5-stage view customers see. Internal factory steps are hidden. */
export const CUSTOMER_STAGES = ['נשלחה', 'אושרה', 'בהכנה', 'בדרך', 'נמסרה'] as const;

export function customerStageIndex(status: OrderStatus): number {
  switch (status) {
    case 'DRAFT':
      return -1;
    case 'SUBMITTED':
    case 'PENDING_APPROVAL':
      return 0;
    case 'APPROVED':
      return 1;
    case 'RECEIVED_BY_OPS':
    case 'PRODUCTION_PLANNING':
    case 'IN_PRODUCTION':
    case 'AWAITING_QC':
    case 'PACKING':
    case 'READY_TO_SHIP':
      return 2;
    case 'LOADED':
    case 'IN_TRANSIT':
      return 3;
    case 'DELIVERED':
    case 'SIGNED_NOTE_RECEIVED':
    case 'COMPLETED':
    case 'SENT_TO_BILLING':
      return 4;
    default:
      return -1;
  }
}

/** Tone used by StatusTag in the design system. */
export function statusTone(status: OrderStatus): 'neutral' | 'info' | 'brand' | 'success' | 'warning' | 'danger' {
  if (status === 'DRAFT' || status === 'REJECTED' || status === 'CANCELLED') return 'neutral';
  if (status === 'ON_HOLD') return 'warning';
  if (status === 'EXCEPTION') return 'danger';
  const i = ORDER_STATUSES.indexOf(status);
  if (i <= 2) return 'info'; // 2-3
  if (i <= 9) return 'brand'; // 4-10
  if (i <= 11) return 'info'; // 11-12
  return 'success'; // 13-16
}
