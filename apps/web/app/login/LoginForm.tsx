'use client';
import { useActionState } from 'react';
import { loginAction, type LoginState } from '../actions/auth';

export default function LoginForm({ notice }: { notice?: string }) {
  const [s, act, pending] = useActionState<LoginState, FormData>(loginAction, { email: '' });
  return (
    <form action={act} className="stack" noValidate>
      {notice && <p className="cx-note warn">{notice}</p>}
      <div className="fld">
        <label htmlFor="l-email">מייל (שם המשתמש)</label>
        <input id="l-email" name="email" type="email" autoComplete="username" dir="ltr" required defaultValue={s.email} aria-describedby="l-msg" />
      </div>
      <div className="fld">
        <label htmlFor="l-pass">סיסמה</label>
        <input id="l-pass" name="password" type="password" autoComplete="current-password" dir="ltr" required aria-describedby="l-msg" />
      </div>
      <p id="l-msg" role="status" className={`form-msg ${s.error ? 'err' : ''}`}>{s.error || ''}</p>
      <button className="btn" disabled={pending} data-testid="login-submit">{pending ? 'רגע…' : 'כניסה'}</button>
      <p className="hint">שכחתם סיסמה או עוד לא הפעלתם את החשבון? המנהל ישלח לכם קישור הפעלה.</p>
    </form>
  );
}
