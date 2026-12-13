import { setDnAction } from '@/app/actions/factory';

/** Delivery note number(s) from the accounting system, entered after picking. `back` picks where the form returns to. */
export default function DnForm({ orderId, value, back, msg }: { orderId: string; value: string | null; back: 'pick' | 'admin'; msg?: string }) {
  return (
    <form action={setDnAction} className="card-box inline-form dn-form" style={{ marginBottom: 14 }}>
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="back" value={back} />
      <div className="fld">
        <label htmlFor="dn-no">מספר תעודת משלוח</label>
        <input id="dn-no" name="dnNumbers" required maxLength={200} dir="ltr" defaultValue={value || ''} placeholder="למשל 5012" />
      </div>
      <button className="btn" data-testid="dn-save">
        {value ? 'עדכון' : 'שמירה'}
      </button>
      {msg === 'dn' && <p className="form-msg err">צריך למלא מספר תעודת משלוח.</p>}
      {msg === 'dnwait' && <p className="form-msg err">אפשר להזין מספר תעודה רק אחרי שכל הקרטונים נסגרו בליקוט.</p>}
      {msg === 'ok' && <p className="form-msg ok">נשמר.</p>}
      <p className="hint" style={{ flexBasis: '100%', margin: 0 }}>
        מפיקים את התעודה בהנהלת החשבונות אחרי שהליקוט הושלם, ומזינים כאן את המספר. אפשר כמה מספרים מופרדים בפסיק.
      </p>
    </form>
  );
}
