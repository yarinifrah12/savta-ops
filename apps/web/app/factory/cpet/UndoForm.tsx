'use client';
import { useActionState, useState } from 'react';
import type { ScanState } from '@/app/actions/factory';

/** Undo / take apart with a written reason (logged). Shift managers only; the server checks the role again. */
export default function UndoForm({
  action,
  code,
  field = 'code',
  label = 'ביטול סריקה',
  confirm = 'ביטול הסריקה',
}: {
  action: (p: ScanState, f: FormData) => Promise<ScanState>;
  code: string;
  field?: string;
  label?: string;
  confirm?: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, run, pending] = useActionState(action, null);
  if (!open)
    return (
      <button type="button" className="btn-ghost sm" onClick={() => setOpen(true)}>
        {label}
      </button>
    );
  return (
    <form action={run} className="inline-form">
      <input type="hidden" name={field} value={code} />
      <label className="sr" htmlFor={`why-${code}`}>
        סיבה (נרשמת ביומן)
      </label>
      <input id={`why-${code}`} name="reason" placeholder="סיבה" required minLength={3} autoFocus />
      <button className="btn sm" disabled={pending}>
        {confirm}
      </button>
      <button type="button" className="btn-ghost sm" onClick={() => setOpen(false)}>
        חזרה
      </button>
      {state && !state.ok && (
        <small className="form-msg err" role="alert">
          {state.msg}
        </small>
      )}
    </form>
  );
}
