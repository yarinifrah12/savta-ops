'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Submits its form as soon as a field changes (owner, 2026-12-13: no extra "הצגה" click).
 * Without JavaScript the plain "הצגה" button is still there.
 */
export default function AutoSubmit({ label = 'הצגה' }: { label?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const go = (e: Event) => {
      const t = e.target as HTMLInputElement;
      if (t.type === 'search' || t.type === 'text') return; // free text waits for Enter
      form.requestSubmit();
    };
    form.addEventListener('change', go);
    setLive(true);
    return () => form.removeEventListener('change', go);
  }, []);
  return (
    <button ref={ref} className="btn-ghost sm" hidden={live} style={live ? { display: 'none' } : undefined}>
      {label}
    </button>
  );
}
