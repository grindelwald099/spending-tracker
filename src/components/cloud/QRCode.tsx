"use client";

import { useEffect, useState } from "react";

/** Renders a scannable QR code as inline SVG, generated entirely in the browser. */
export function QRCode({ value, size = 160, className = "" }: { value: string; size?: number; className?: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError(false);
    import("qrcode")
      .then((QR) => QR.toString(value, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#0f172a", light: "#ffffff" } }))
      .then((s) => !cancelled && setSvg(s))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [value]);

  if (error)
    return (
      <div style={{ width: size, height: size }} className={`flex items-center justify-center rounded-lg bg-slate-100 p-3 text-center text-xs text-slate-500 ${className}`}>
        Link too long for a QR code
      </div>
    );
  if (!svg) return <div style={{ width: size, height: size }} className={`skeleton ${className}`} aria-label="Generating QR code" />;
  return (
    <div
      role="img"
      aria-label="QR code for the share link"
      style={{ width: size, height: size }}
      className={`overflow-hidden rounded-lg bg-white [&>svg]:h-full [&>svg]:w-full ${className}`}
      // The SVG string comes from the qrcode library, not from user input.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
