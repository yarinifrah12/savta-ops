'use client';
import { useActionState } from 'react';
import { activateAction, type ActivateState } from '../actions/auth';

export default function ActivateForm({ token, min, email }: { token: string; min: number; email: string }) {
  const [s, act, pending] = useActionState<ActivateState, FormData>(activateAction, {});
  return (
    <form action={act} className="stack">
      <input type="hidden" name="t" value={token} />
      {/* lets password managers save the pair */}
      <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
      <div className="fld">
        <label htmlFor="a-pass">סיסמה חדשה</label>
        <input id="a-pass" name="password" type="password" autoComplete="new-password" dir="ltr" minLength={min} required aria-describedby="a-msg" />
      </div>
      <div className="fld">
        <label htmlFor="a-conf">שוב את הסיסמה</label>
        <input id="a-conf" name="confirm" type="password" autoComplete="new-password" dir="ltr" minLength={min} required aria-describedby="a-msg" />
      </div>
      <p id="a-msg" role="status" className={`form-msg ${s.error ? 'err' : ''}`}>{s.error || ''}</p>
      <button className="btn" disabled={pending} data-testid="activate-submit">{pending ? 'רגע…' : 'שמירה וכניסה'}</button>
    </form>
  );
}
