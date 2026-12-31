"use client";

import { useEffect, useState } from "react";

/**
 * Input berat kiloan dengan titik otomatis.
 * Setelah 2 angka, angka berikutnya otomatis jadi desimal:
 * ketik 1012 -> 10.12, ketik 101 -> 10.1. Jadi tidak bisa
 * tidak sengaja jadi 101.1 kg. Berat di bawah 10 kg tetap
 * bisa diketik biasa, misalnya 6.1.
 */
export function formatBeratKetik(raw: string): string {
  const bersih = raw.replace(",", ".").replace(/[^0-9.]/g, "");
  const adaTitik = bersih.includes(".");
  const digits = bersih.replace(/\./g, "");

  if (!adaTitik) {
    const d = digits.slice(0, 4);
    if (d.length <= 2) return d;
    return `${d.slice(0, 2)}.${d.slice(2)}`;
  }

  const [bulatRaw, desimalRaw = ""] = bersih.split(".");
  if (bulatRaw.length > 2) {
    const d = digits.slice(0, 4);
    return d.length <= 2 ? d : `${d.slice(0, 2)}.${d.slice(2)}`;
  }
  return `${bulatRaw.slice(0, 2)}.${desimalRaw.replace(/\./g, "").slice(0, 2)}`;
}

export default function BeratInput({
  value,
  onChangeQty,
  onFocus,
  ariaLabel,
  className,
}: {
  value: number;
  onChangeQty: (qty: number) => void;
  onFocus?: () => void;
  ariaLabel: string;
  className?: string;
}) {
  const [text, setText] = useState(value ? String(value) : "");

  useEffect(() => {
    const parsed = parseFloat(text) || 0;
    if (parsed !== value) {
      setText(value ? String(value) : "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <input
      type="text"
      inputMode="decimal"
      value={text}
      placeholder="0"
      onFocus={onFocus}
      onChange={(e) => {
        const next = formatBeratKetik(e.target.value);
        setText(next);
        onChangeQty(parseFloat(next) || 0);
      }}
      aria-label={ariaLabel}
      className={className}
    />
  );
}
