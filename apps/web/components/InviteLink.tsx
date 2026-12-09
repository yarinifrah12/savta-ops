'use client';
import { useActionState, useState } from 'react';
import { inviteLinkAction, type InviteState } from '@/app/actions/admin';

/** Shows a one-time activation link once, with a copy button and a WhatsApp share. */
export default function InviteLink({ userId, hasPassword }: { userId: string; hasPassword: boolean }) {
  const [s, act, pending] = useActionState<InviteState, FormData>(inviteLinkAction, {});
  const [copied, setCopied] = useState(false);
  if (s.link) {
    const text = `קישור להפעלת החשבון בסבתא מסעודי (תקף ל־7 ימים): ${s.link}`;
    return (
      <div className="invite-box">
        <span className={s.mailed ? 'muted' : 'form-msg err'}>{s.mailed ? 'נשלח למייל. אפשר גם לשלוח ידנית:' : 'המייל לא נשלח. אפשר לשלוח את הקישור ידנית:'}</span>
        <input readOnly value={s.link} dir="ltr" aria-label="קישור הפעלה" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="btn-ghost sm" onClick={() => navigator.clipboard.writeText(s.link!).then(() => setCopied(true))}>
          {copied ? 'הועתק' : 'העתקה'}
        </button>
        <a className="btn-ghost sm" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
          וואטסאפ
        </a>
      </div>
    );
  }
  return (
    <form action={act}>
      <input type="hidden" name="userId" value={userId} />
      <button className="btn-ghost sm" disabled={pending} data-testid="invite-link">
        {hasPassword ? 'איפוס סיסמה' : 'שליחת הזמנה שוב'}
      </button>
      {s.error && <span className="form-msg err">{s.error}</span>}
    </form>
  );
}
