'use client';
export default function PrintButton() {
  return (
    <button className="btn" onClick={() => window.print()}>
      הדפסה / שמירה כ־PDF
    </button>
  );
}
