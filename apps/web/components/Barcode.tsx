'use client';
import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

/** Code 128 barcode drawn as SVG (sharp at any print size). */
export default function Barcode({ value, className }: { value: string; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (ref.current) JsBarcode(ref.current, value, { format: 'CODE128', displayValue: false, margin: 0, height: 40, width: 2 });
  }, [value]);
  return <svg ref={ref} className={className} role="img" aria-label={`ברקוד ${value}`} preserveAspectRatio="none" />;
}
