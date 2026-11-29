'use client';
import { useActionState } from 'react';
import { loginAction, type LoginState } from '../actions/auth';

export default function LoginForm({ notice }: { notice?: string }) {
  const [s, act, pending] = useActionState<LoginState, FormData>(loginAction, { step: 'email', email: '' });
  return (
    <form action={act} className="stack" noValidate>
      {notice && <p className="cx-note warn">{notice}</p>}
      <div className="fld">
        <label htmlFor="l-email">מייל</label>
        <input id="l-email" name="email" type="email" autoComplete="email" dir="ltr" required defaultValue={s.email}
          readOnly={s.step === 'code'} aria-describedby="l-msg" />
      </div>
      {s.step === 'code' && (
        <div className="fld">
          <label htmlFor="l-code">הקוד שקיבלתם במייל</label>
          <input id="l-code" name="code" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6}
            pattern="\d{6}" required autoFocus aria-describedby="l-msg" />
        </div>
      )}
      <p id="l-msg" role="status" className={`form-msg ${s.error ? 'err' : ''}`}>{s.error || s.info || ''}</p>
      <button className="btn" disabled={pending} data-testid="login-submit">
        {pending ? 'רגע…' : s.step === 'email' ? 'שליחת קוד' : 'כניסה'}
      </button>
      {s.step === 'code' && (
        <button className="btn-ghost" name="resend" value="1" disabled={pending}>שליחת קוד חדש</button>
      )}
    </form>
  );
}
