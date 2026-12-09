'use client';
import { useEffect } from 'react';

/** Opens the print dialog once when a carton has just closed; a reprint is started by the button instead. */
export default function AutoPrint({ once }: { once: boolean }) {
  useEffect(() => {
    if (!once) return;
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, [once]);
  return (
    <button type="button" className="btn-ghost sm" onClick={() => window.print()}>
      הדפסה
    </button>
  );
}
