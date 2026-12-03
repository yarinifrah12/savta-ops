'use client';
export default function PrintButton({ label = 'הדפסה / שמירה כ־PDF' }: { label?: string }) {
  return (
    <button className="btn" onClick={() => window.print()}>
      {label}
    </button>
  );
}
