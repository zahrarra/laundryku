"use client";

import { useEffect, useState } from "react";
import LaundryLogo from "@/components/LaundryLogo";
import { DEFAULT_LAUNDRY_CONFIG } from "@/lib/config";
import { rupiah, tanggalJamDetik } from "@/lib/format";
import { formatUnitLabel } from "@/lib/pricing";
import {
  DEFAULT_PRINTER_SETTINGS,
  loadPrinterSettings,
  type PaperWidth,
  type PrinterSettings,
} from "@/lib/printer";
import type { PaymentStatus } from "@/lib/types";

export interface ThermalReceiptItem {
  service_name: string;
  unit: string;
  qty: number;
  price: number;
  subtotal: number;
}

export interface ThermalReceiptProps {
  laundryName: string;
  laundryCode?: string;
  laundryTagline?: string;
  laundryAddress?: string;
  laundryPhone?: string;
  laundryContact?: string;
  laundryLogoUrl?: string;
  createdAt: string;
  orderNumber: string;
  customerName: string;
  customerPhone?: string;
  items: ThermalReceiptItem[];
  total: number;
  paidAmount?: number;
  paymentStatus?: PaymentStatus;
  estimatedDone?: string | null;
  cashierName?: string;
  notes?: string;
  paperWidth?: PaperWidth;
  showLogo?: boolean;
  className?: string;
}

export default function ThermalReceipt({
  laundryName,
  laundryCode,
  laundryTagline,
  laundryAddress,
  laundryPhone,
  laundryContact,
  laundryLogoUrl,
  createdAt,
  orderNumber,
  customerName,
  customerPhone,
  items,
  total,
  paidAmount,
  paymentStatus,
  estimatedDone,
  cashierName,
  notes,
  paperWidth,
  showLogo,
  className = "",
}: ThermalReceiptProps) {
  const [settings, setSettings] = useState<PrinterSettings>(
    DEFAULT_PRINTER_SETTINGS
  );

  useEffect(() => {
    setSettings(loadPrinterSettings());
    function onUpdate(e: Event) {
      const detail = (e as CustomEvent<PrinterSettings>).detail;
      if (detail) setSettings(detail);
    }
    window.addEventListener("laundry-printer-settings-updated", onUpdate);
    return () => {
      window.removeEventListener("laundry-printer-settings-updated", onUpdate);
    };
  }, []);

  const effectiveWidth: PaperWidth = paperWidth ?? settings.paperWidth;
  const effectiveShowLogo: boolean = showLogo ?? settings.showLogo;
  const pageWidthMm = effectiveWidth === "58" ? "58mm" : "80mm";

  const safeName = (laundryName || "").trim() || DEFAULT_LAUNDRY_CONFIG.name;
  const safeCode = (laundryCode || "").trim();
  const safeTagline =
    (laundryTagline || "").trim() || DEFAULT_LAUNDRY_CONFIG.tagline;
  const taglineLines = safeTagline
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const contactLine = [
    laundryPhone?.trim() ? `WA ${laundryPhone.trim()}` : "",
    laundryContact?.trim() || "",
  ]
    .filter(Boolean)
    .join(" · ");

  const totalNum = Math.max(0, Number(total) || 0);
  const hasPaid = paidAmount !== undefined && paidAmount !== null;
  const paidNum = hasPaid ? Math.max(0, Number(paidAmount) || 0) : 0;
  const changeNum = paidNum >= totalNum ? paidNum - totalNum : 0;
  const kurangNum = paidNum > 0 && paidNum < totalNum ? totalNum - paidNum : 0;

  const dynamicPrintCss = `
@media print {
  @page {
    size: ${pageWidthMm} auto;
    margin: 2mm 3mm;
  }
  html,
  body {
    width: ${pageWidthMm} !important;
    max-width: ${pageWidthMm} !important;
    margin: 0 !important;
    padding: 0 !important;
    background: #ffffff !important;
    color: #000000 !important;
  }
  .st-page-bg,
  .st-page-container,
  .st-shell-full {
    width: ${pageWidthMm} !important;
    max-width: ${pageWidthMm} !important;
    min-height: auto !important;
    margin: 0 !important;
    padding: 0 !important;
    background: #ffffff !important;
  }
}
`;

  return (
    <div className={className}>
      <style dangerouslySetInnerHTML={{ __html: dynamicPrintCss }} />
      <section
        className={
          effectiveWidth === "58"
            ? "st-thermal-receipt is-58mm"
            : "st-thermal-receipt"
        }
        aria-label={`Struk cetak ${orderNumber}`}
      >
        <header className="st-thermal-header">
          {effectiveShowLogo && (
            <div className="st-thermal-logo">
              <LaundryLogo
                src={laundryLogoUrl}
                alt={`Logo ${safeName}`}
                size={effectiveWidth === "58" ? 34 : 40}
              />
            </div>
          )}
          <div className="st-thermal-name">
            {safeName}
            {safeCode ? ` (${safeCode})` : ""}
          </div>
          {taglineLines.map((line, idx) => (
            <div className="st-thermal-tagline" key={idx}>
              {line}
            </div>
          ))}
          {laundryAddress?.trim() && (
            <div className="st-thermal-tagline">{laundryAddress.trim()}</div>
          )}
          {contactLine && (
            <div className="st-thermal-tagline">{contactLine}</div>
          )}
        </header>

        <div className="st-thermal-divider" aria-hidden="true" />

        <div
          style={{
            textAlign: "center",
            fontSize: "22px",
            fontWeight: 800,
            lineHeight: 1.15,
            padding: "6px 0",
            wordBreak: "break-word",
          }}
        >
          {customerName || "Pelanggan Umum"}
        </div>

        <div className="st-thermal-divider" aria-hidden="true" />

        <div className="st-thermal-meta">
          <div className="st-thermal-meta-row">
            <span>Tgl</span>
            <span>:</span>
            <span>{tanggalJamDetik(createdAt)}</span>
          </div>
          <div className="st-thermal-meta-row">
            <span>No. Struk</span>
            <span>:</span>
            <strong>{orderNumber || "-"}</strong>
          </div>
          <div className="st-thermal-meta-row">
            <span>Pelanggan</span>
            <span>:</span>
            <span>{customerName || "Pelanggan Umum"}</span>
          </div>
          <div className="st-thermal-meta-row">
            <span>No. Telp</span>
            <span>:</span>
            <span>{customerPhone?.trim() || "-"}</span>
          </div>
          <div className="st-thermal-meta-row">
            <span>Status</span>
            <span>:</span>
            <span>{paymentStatus === "lunas" ? "Lunas" : "Belum Lunas"}</span>
          </div>
          {estimatedDone && (
            <div className="st-thermal-meta-row">
              <span>Est</span>
              <span>:</span>
              <span>
                {Math.max(
                  0,
                  Math.round(
                    (new Date(estimatedDone + "T00:00:00").getTime() -
                      new Date(
                        new Date(createdAt).toISOString().slice(0, 10) +
                          "T00:00:00"
                      ).getTime()) /
                      86400000
                  )
                )}{" "}
                Hari {estimatedDone}
              </span>
            </div>
          )}
        </div>

        <div className="st-thermal-divider" aria-hidden="true" />

        <div className="st-thermal-items">
          {items.map((item, idx) => {
            const qtyNum = Number(item.qty) || 0;
            const priceNum = Number(item.price) || 0;
            const subNum = Number(item.subtotal) || 0;
            const unitLabel = formatUnitLabel(item.unit);
            const minApplied =
              priceNum > 0 && subNum > Math.round(qtyNum * priceNum);
            const billedQty = minApplied
              ? Math.round((subNum / priceNum) * 10) / 10
              : qtyNum;

            return (
              <div className="st-thermal-item" key={idx}>
                <div className="st-thermal-item-name">{item.service_name}</div>
                <div className="st-thermal-item-row">
                  <span>
                    {qtyNum} {unitLabel} × {rupiah(priceNum)}
                  </span>
                  <span className="st-thermal-item-amount">
                    {rupiah(subNum)}
                  </span>
                </div>
                {minApplied && (
                  <div className="st-thermal-item-min">
                    Min. {billedQty} {unitLabel}
                  </div>
                )}
              </div>
            );
          })}
          {notes?.trim() && (
            <div className="st-thermal-notes">Catatan: {notes.trim()}</div>
          )}
        </div>

        <div className="st-thermal-divider" aria-hidden="true" />

        <div className="st-thermal-totals">
          <div className="st-thermal-total-row">
            <span>Total</span>
            <span>:</span>
            <strong>{rupiah(totalNum)}</strong>
          </div>
          {hasPaid && (paidNum > 0 || paymentStatus === "lunas") && (
            <>
              <div className="st-thermal-total-row">
                <span>Bayar</span>
                <span>:</span>
                <span>{rupiah(paidNum)}</span>
              </div>
              {kurangNum > 0 ? (
                <div className="st-thermal-total-row">
                  <span>Kurang</span>
                  <span>:</span>
                  <strong>{rupiah(kurangNum)}</strong>
                </div>
              ) : (
                <div className="st-thermal-total-row">
                  <span>Kembalian</span>
                  <span>:</span>
                  <strong>{rupiah(changeNum)}</strong>
                </div>
              )}
            </>
          )}
        </div>

        <div className="st-thermal-divider" aria-hidden="true" />

        <footer className="st-thermal-footer">
          <div className="st-thermal-thanks">Terima Kasih Telah Berkunjung</div>
        </footer>
      </section>
    </div>
  );
}
