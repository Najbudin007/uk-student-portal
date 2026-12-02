"use client";
import * as React from "react";
import QRCode from "qrcode";

/** A QR code drawn in the browser (nothing is sent to a third party). */
export function Qr({ value, size = 180, label, className }: { value: string; size?: number; label: string; className?: string }) {
  const [src, setSrc] = React.useState<string | null>(null);
  React.useEffect(() => {
    QRCode.toDataURL(value, { width: size * 2, margin: 1, errorCorrectionLevel: "M" }).then(setSrc).catch(() => setSrc(null));
  }, [value, size]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} width={size} height={size} alt={label} className={className} /> : <div style={{ width: size, height: size }} className="animate-pulse rounded bg-surface-2" />;
}

export async function qrDataUrl(value: string, size = 1024) {
  return QRCode.toDataURL(value, { width: size, margin: 2, errorCorrectionLevel: "M" });
}
