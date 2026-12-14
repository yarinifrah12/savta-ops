'use client';
import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

/** Code 128 barcode drawn as SVG (sharp at any print size). */
/** `module` (a CSS length) fixes the width of one bar unit, so bars print evenly instead of being stretched to fit. */
export default function Barcode({ value, className, module }: { value: string; className?: string; module?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    JsBarcode(el, value, { format: 'CODE128', displayValue: false, margin: 0, height: 40, width: 2 });
    if (module) {
      const units = parseFloat(el.getAttribute('width') || '0') / 2;
      el.style.width = `calc(${units} * ${module})`;
      el.style.flex = 'none';
    }
  }, [value, module]);
  return <svg ref={ref} className={className} role="img" aria-label={`ברקוד ${value}`} preserveAspectRatio="none" />;
}
