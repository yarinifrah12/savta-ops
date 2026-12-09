'use client';
import { useActionState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import type { ScanState } from '@/app/actions/factory';

/** Short tones: a high beep for a good scan, a low buzz for a blocked one (owner: every error plays a sound). */
function tone(ok: boolean) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = ok ? 'sine' : 'square';
    o.frequency.value = ok ? 1200 : 220;
    g.gain.value = ok ? 0.15 : 0.25;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + (ok ? 0.12 : 0.45));
  } catch {
    /* no audio: the message on screen still says what happened */
  }
}

/**
 * Scanner input: a USB/Bluetooth reader types the code and presses Enter. The field empties and keeps focus
 * after every scan, so scanning goes on without a mouse.
 */
export default function ScanBox({
  action,
  hidden,
  label,
  placeholder,
  weight,
  onCarton,
}: {
  action: (p: ScanState, f: FormData) => Promise<ScanState>;
  hidden: Record<string, string>;
  label: string;
  placeholder: string;
  weight?: boolean;
  onCarton?: string; // URL prefix to open when a carton closes (its id is appended)
}) {
  const [state, run, pending] = useActionState(action, null);
  const ref = useRef<HTMLInputElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (!state) return;
    tone(state.ok);
    if (ref.current) {
      ref.current.value = '';
      ref.current.focus();
    }
    if (state.cartonId && onCarton) router.push(`${onCarton}${state.cartonId}`);
  }, [state, onCarton, router]);
  return (
    <form action={run} className="card-box scan-box">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <div className="scan-row">
        <div className="fld grow">
          <label htmlFor="scan-code">{label}</label>
          <input ref={ref} id="scan-code" name="code" autoFocus autoComplete="off" autoCapitalize="off" spellCheck={false} dir="ltr" placeholder={placeholder} data-testid="scan-input" />
        </div>
        {weight && (
          <div className="fld wt">
            <label htmlFor="scan-wt">משקל (ק״ג, אם נשקל)</label>
            <input id="scan-wt" name="weight" inputMode="decimal" autoComplete="off" dir="ltr" placeholder="לא חובה" />
          </div>
        )}
        <button className="btn-ghost sm" disabled={pending}>
          הוספה
        </button>
      </div>
      {state && (
        <p className={`scan-msg ${state.ok ? 'ok' : 'err'}`} role="alert" data-testid="scan-msg">
          {state.msg}
        </p>
      )}
    </form>
  );
}
