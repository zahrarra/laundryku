"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { SetupNotice } from "@/components/Shell";
import LaundryLogo from "@/components/LaundryLogo";
import ThermalReceipt from "@/components/ThermalReceipt";
import WaNotaImageModal from "@/components/WaNotaImageModal";
import {
  generateNotaImage,
  shareNotaImageDirect,
  type GeneratedNotaImage,
  type NotaImagePayload,
} from "@/lib/notaImage";
import { rupiah, tanggal, tanggalWaktu } from "@/lib/format";
import { buildWaNotaMessage } from "@/lib/nota";
import { STATUS_LABEL, type PublicNota } from "@/lib/types";
import { formatUnitLabel } from "@/lib/pricing";
import { resolveLaundryIdentity } from "@/lib/config";
import {
  executeThermalPrint,
  RAWBT_PLAYSTORE_URL,
  type ThermalPrintResult,
} from "@/lib/bluetoothPrinter";
import { loadThermalMeta, type ThermalOrderMeta } from "@/lib/thermal";

export default function NotaPublik() {
  const params = useParams<{ token: string }>();
  const [nota, setNota] = useState<PublicNota | null>(null);
  const [status, setStatus] = useState<"memuat" | "ok" | "tidak-ada">("memuat");
  const [cachedMeta, setCachedMeta] = useState<ThermalOrderMeta | null>(null);
  const [showThermalPreview, setShowThermalPreview] = useState(false);
  const [showWaModal, setShowWaModal] = useState(false);
  const [sharingWa, setSharingWa] = useState(false);
  const [preGeneratedWaImage, setPreGeneratedWaImage] =
    useState<GeneratedNotaImage | null>(null);
  const [waModalNotice, setWaModalNotice] = useState<{
    tone: "info" | "warn" | "err";
    text: string;
  } | null>(null);
  const [printingThermal, setPrintingThermal] = useState(false);
  const [printFeedback, setPrintFeedback] = useState<{
    tone: "info" | "warn" | "err";
    text: string;
    showPlayStore?: boolean;
    showBrowserFallback?: boolean;
  } | null>(null);

  useEffect(() => {
    setCachedMeta(loadThermalMeta(params.token));
  }, [params.token]);

  useEffect(() => {
    if (!supabase || !params.token) return;
    supabase
      .rpc("get_public_nota", { p_token: params.token })
      .then(({ data, error }) => {
        if (error || !data) {
          setStatus("tidak-ada");
        } else {
          setNota(data as PublicNota);
          setStatus("ok");
        }
      });
  }, [params.token]);

  if (!supabase) return <SetupNotice />;

  const identity = nota
    ? resolveLaundryIdentity({
        name: nota.laundry_name,
        code: nota.laundry_code,
        tagline: nota.laundry_tagline,
        logo_url: nota.laundry_logo,
        phone: nota.laundry_phone,
        address: nota.laundry_address,
        contact_info: nota.laundry_contact,
      })
    : null;

  const resolvedPhone = nota
    ? (nota.customer_phone || "").trim() || cachedMeta?.customerPhone || "-"
    : "-";
  const resolvedPaidAmount = nota
    ? nota.paid_amount !== undefined && nota.paid_amount !== null
      ? Number(nota.paid_amount)
      : cachedMeta?.paidAmount !== undefined
        ? cachedMeta.paidAmount
        : nota.payment_status === "lunas"
          ? Number(nota.total)
          : 0
    : 0;
  const resolvedCashier = nota
    ? (nota.cashier_name || "").trim() || cachedMeta?.cashierName || "Kasir"
    : "Kasir";

  const waImagePayload = useMemo<NotaImagePayload | null>(() => {
    if (!nota || !identity) return null;
    return {
      laundryName: identity.name,
      laundryCode: identity.code,
      laundryLogoUrl: identity.logo_url,
      laundryAddress: identity.address,
      laundryPhone: identity.phone,
      laundryContact: identity.contact_info,
      orderNumber: nota.order_number,
      createdAt: nota.created_at,
      customerName: nota.customer_name,
      customerPhone: resolvedPhone === "-" ? "" : resolvedPhone,
      items: nota.items,
      total: Number(nota.total),
      paidAmount: resolvedPaidAmount,
      paymentStatus: nota.payment_status,
      orderStatus: nota.status,
      estimatedDone: nota.estimated_done,
      cashierName: resolvedCashier,
      notes: nota.notes,
      notaUrl: typeof window !== "undefined" ? window.location.href : "",
    };
  }, [nota, identity, resolvedPhone, resolvedPaidAmount, resolvedCashier]);

  useEffect(() => {
    if (!waImagePayload) {
      setPreGeneratedWaImage(null);
      return;
    }
    let cancelled = false;
    generateNotaImage(waImagePayload)
      .then((img) => {
        if (!cancelled) setPreGeneratedWaImage(img);
      })
      .catch(() => {
        if (!cancelled) setPreGeneratedWaImage(null);
      });
    return () => {
      cancelled = true;
    };
  }, [waImagePayload]);

  async function handleShareWaGambar() {
    if (!waImagePayload) return;
    setSharingWa(true);
    setPrintFeedback(null);
    const res = await shareNotaImageDirect(
      waImagePayload,
      preGeneratedWaImage
    );
    setPreGeneratedWaImage(res.image);
    setSharingWa(false);

    if (res.status === "shared") {
      setPrintFeedback({ tone: "info", text: res.message });
      return;
    }
    if (res.status === "cancelled") {
      setPrintFeedback({ tone: "warn", text: res.message });
      return;
    }
    setWaModalNotice({
      tone: res.status === "error" ? "err" : "warn",
      text: res.message,
    });
    setShowWaModal(true);
  }

  async function handleCetakThermal() {
    if (!nota || !identity) return;
    setPrintingThermal(true);
    setPrintFeedback(null);

    const res: ThermalPrintResult = await executeThermalPrint(
      {
        laundryName: identity.name,
        laundryCode: identity.code,
        laundryTagline: identity.tagline,
        laundryAddress: identity.address,
        laundryPhone: identity.phone,
        laundryContact: identity.contact_info,
        laundryLogoUrl: identity.logo_url,
        orderNumber: nota.order_number,
        createdAt: nota.created_at,
        customerName: nota.customer_name,
        customerPhone: resolvedPhone === "-" ? "" : resolvedPhone,
        items: nota.items,
        total: Number(nota.total),
        paidAmount: resolvedPaidAmount,
        paymentStatus: nota.payment_status,
        orderStatus: nota.status,
        estimatedDone: nota.estimated_done,
        cashierName: resolvedCashier,
        notes: nota.notes,
      },
      {
        onBrowserPrint: () => window.print(),
      }
    );
    setPrintingThermal(false);

    if (res.status === "browser_opened") return;
    if (res.status === "rawbt_missing" || res.status === "not_android") {
      setPrintFeedback({
        tone: "warn",
        text: res.message,
        showPlayStore: res.status === "rawbt_missing",
        showBrowserFallback: true,
      });
      return;
    }
    if (res.status === "ble_error" || res.status === "error") {
      setPrintFeedback({
        tone: "err",
        text: res.message,
        showBrowserFallback: true,
      });
      return;
    }
    setPrintFeedback({ tone: "info", text: res.message });
  }

  return (
    <main className="st-page-container" style={{ maxWidth: 600 }}>
      {status === "memuat" && (
        <div className="st-card">
          <p className="st-section-hint" style={{ margin: 0 }}>
            Memuat nota digital...
          </p>
        </div>
      )}

      {status === "tidak-ada" && (
        <div className="st-card">
          <h1 className="st-page-title">Nota tidak ditemukan</h1>
          <p className="st-page-subtitle">
            Link nota ini tidak berlaku. Periksa kembali link dari kasir.
          </p>
        </div>
      )}

      {status === "ok" && nota && identity && (
        <>
          {!showThermalPreview && (
            <div
              className="st-nota-card no-print"
              style={{ position: "static" }}
            >
            <div className="st-nota-head">
              <div className="st-nota-top">
                <span className="st-nota-eyebrow">NOTA DIGITAL TRANSAKSI</span>
                <span className="st-nota-code tabular-nums">
                  {nota.order_number}
                </span>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  marginTop: 4,
                }}
              >
                <LaundryLogo
                  src={identity.logo_url}
                  alt={`Logo ${identity.name}`}
                  size={52}
                />
                <div style={{ minWidth: 0 }}>
                  <h1
                    style={{
                      margin: 0,
                      fontFamily: "var(--st-font-display)",
                      fontSize: 24,
                      lineHeight: "30px",
                      fontWeight: 700,
                    }}
                  >
                    {identity.name}
                  </h1>
                  <div
                    className="tabular-nums"
                    style={{ fontSize: 13, opacity: 0.92, marginTop: 2 }}
                  >
                    No. Nota: <strong>{nota.order_number}</strong> ·{" "}
                    {tanggalWaktu(nota.created_at)}
                  </div>
                </div>
              </div>

              {identity.address && (
                <div style={{ fontSize: 13, opacity: 0.85 }}>
                  {identity.address}
                </div>
              )}
              {(identity.phone || identity.contact_info) && (
                <div style={{ fontSize: 13, opacity: 0.85 }}>
                  {[
                    identity.phone ? `WA: ${identity.phone}` : "",
                    identity.contact_info,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              )}
            </div>

            <div className="st-nota-body">
              <div className="st-extra-list">
                <div className="st-extra-row">
                  <span className="st-section-hint">No. Nota</span>
                  <strong className="st-td-code tabular-nums">
                    {nota.order_number}
                  </strong>
                </div>
                <div className="st-extra-row">
                  <span className="st-section-hint">Tgl Masuk</span>
                  <span
                    className="tabular-nums"
                    style={{ whiteSpace: "nowrap" }}
                  >
                    {tanggalWaktu(nota.created_at)}
                  </span>
                </div>
                <div className="st-extra-row">
                  <span className="st-section-hint">Pelanggan</span>
                  <strong>{nota.customer_name}</strong>
                </div>
                {resolvedPhone !== "-" && (
                  <div className="st-extra-row">
                    <span className="st-section-hint">WA Pelanggan</span>
                    <span className="tabular-nums">{resolvedPhone}</span>
                  </div>
                )}
                <div className="st-extra-row">
                  <span className="st-section-hint">Est</span>
                  <span
                    className="tabular-nums"
                    style={{ whiteSpace: "nowrap" }}
                  >
                    {nota.estimated_done
                      ? `${nota.estimated_done} | ${tanggalWaktu(nota.created_at).slice(-8)}`
                      : "-"}
                  </span>
                </div>
                <div className="st-extra-row">
                  <span className="st-section-hint">Status cucian</span>
                  <span
                    className={`st-status-pill ${
                      nota.status === "selesai"
                        ? "st-status-selesai"
                        : nota.status === "diambil"
                          ? "st-status-diambil"
                          : ""
                    }`}
                  >
                    {STATUS_LABEL[nota.status]}
                  </span>
                </div>
                <div className="st-extra-row">
                  <span className="st-section-hint">Pembayaran</span>
                  <span
                    className={
                      nota.payment_status === "lunas"
                        ? "st-badge-tag st-badge-teal"
                        : "st-badge-tag st-badge-unpaid"
                    }
                  >
                    {nota.payment_status === "lunas"
                      ? "Lunas"
                      : "Belum lunas"}
                  </span>
                </div>
              </div>

              <div
                style={{
                  borderTop: "1px dashed var(--st-outline-variant)",
                  paddingTop: 12,
                }}
              >
                <div
                  className="st-field-label"
                  style={{ marginBottom: 8, textTransform: "uppercase" }}
                >
                  Detail Layanan
                </div>
                <div className="st-nota-items">
                  {nota.items.map((i, idx) => {
                    const qtyNum = Number(i.qty);
                    const priceNum = Number(i.price);
                    const subNum = Number(i.subtotal);
                    const minApplied =
                      priceNum > 0 && subNum > Math.round(qtyNum * priceNum);
                    const billedQty = minApplied
                      ? Math.round((subNum / priceNum) * 10) / 10
                      : qtyNum;
                    const unitLabel = formatUnitLabel(i.unit);

                    async function handleCetakThermal() {
    if (!nota || !identity) return;
    setPrintingThermal(true);
    setPrintFeedback(null);

    const res: ThermalPrintResult = await executeThermalPrint(
      {
        laundryName: identity.name,
        laundryCode: identity.code,
        laundryTagline: identity.tagline,
        laundryAddress: identity.address,
        laundryPhone: identity.phone,
        laundryContact: identity.contact_info,
        laundryLogoUrl: identity.logo_url,
        orderNumber: nota.order_number,
        createdAt: nota.created_at,
        customerName: nota.customer_name,
        customerPhone: resolvedPhone === "-" ? "" : resolvedPhone,
        items: nota.items,
        total: Number(nota.total),
        paidAmount: resolvedPaidAmount,
        paymentStatus: nota.payment_status,
        orderStatus: nota.status,
        estimatedDone: nota.estimated_done,
        cashierName: resolvedCashier,
        notes: nota.notes,
      },
      {
        onBrowserPrint: () => window.print(),
      }
    );
    setPrintingThermal(false);

    if (res.status === "browser_opened") return;
    if (res.status === "rawbt_missing" || res.status === "not_android") {
      setPrintFeedback({
        tone: "warn",
        text: res.message,
        showPlayStore: res.status === "rawbt_missing",
        showBrowserFallback: true,
      });
      return;
    }
    if (res.status === "ble_error" || res.status === "error") {
      setPrintFeedback({
        tone: "err",
        text: res.message,
        showBrowserFallback: true,
      });
      return;
    }
    setPrintFeedback({ tone: "info", text: res.message });
  }

  return (
                      <div className="st-nota-item" key={idx}>
                        <div>
                          <div className="st-nota-item-name">
                            {i.service_name}
                          </div>
                          <div className="st-nota-item-meta tabular-nums">
                            {qtyNum} {unitLabel} × {rupiah(priceNum)}
                          </div>
                          {minApplied && (
                            <div className="st-nota-item-min tabular-nums">
                              Dihitung min. {billedQty} {unitLabel}
                            </div>
                          )}
                        </div>
                        <span className="st-nota-item-sub tabular-nums">
                          {rupiah(subNum)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div
                style={{
                  borderTop: "2px solid var(--st-surface-dim)",
                  paddingTop: 12,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <strong style={{ fontSize: 16 }}>Total</strong>
                <span
                  className="tabular-nums"
                  style={{
                    fontFamily: "var(--st-font-display)",
                    fontSize: 24,
                    fontWeight: 700,
                    color: "var(--st-primary)",
                  }}
                >
                  {rupiah(Number(nota.total))}
                </span>
              </div>

              {nota.notes && (
                <div className="st-nota-link-box">
                  <span className="st-section-hint">
                    Catatan: {nota.notes}
                  </span>
                </div>
              )}

              <p
                className="st-section-hint"
                style={{ textAlign: "center", margin: "4px 0 0" }}
              >
                Terima kasih telah mempercayakan cucian Anda kepada kami.
              </p>
            </div>
            </div>
          )}

          <ThermalReceipt
            className={
              showThermalPreview
                ? "st-thermal-preview-card"
                : "st-thermal-print-only"
            }
            laundryName={identity.name}
            laundryCode={identity.code}
            laundryTagline={identity.tagline}
            laundryAddress={identity.address}
            laundryPhone={identity.phone}
            laundryContact={identity.contact_info}
            laundryLogoUrl={identity.logo_url}
            createdAt={nota.created_at}
            orderNumber={nota.order_number}
            customerName={nota.customer_name}
            customerPhone={resolvedPhone}
            items={nota.items}
            total={Number(nota.total)}
            paidAmount={resolvedPaidAmount}
            paymentStatus={nota.payment_status}
            cashierName={resolvedCashier}
            notes={nota.notes}
            estimatedDone={nota.estimated_done}
          />

          {printFeedback && (
            <div
              className={
                printFeedback.tone === "info"
                  ? "st-feedback-ok no-print"
                  : "st-feedback-err no-print"
              }
              role={printFeedback.tone === "info" ? "status" : "alert"}
              style={{
                marginTop: 12,
                flexDirection: "column",
                alignItems: "flex-start",
                gap: 8,
              }}
            >
              <span>{printFeedback.text}</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {printFeedback.showPlayStore && (
                  <a
                    href={RAWBT_PLAYSTORE_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="st-btn-outline"
                    style={{
                      minHeight: 34,
                      padding: "4px 10px",
                      fontSize: 12,
                      background: "#fff",
                    }}
                  >
                    Pasang RawBT (Play Store)
                  </a>
                )}
                {printFeedback.showBrowserFallback && (
                  <button
                    type="button"
                    className="st-btn-outline"
                    style={{
                      minHeight: 34,
                      padding: "4px 10px",
                      fontSize: 12,
                      background: "#fff",
                    }}
                    onClick={() => window.print()}
                  >
                    Cetak Browser
                  </button>
                )}
                <Link
                  href="/pengaturan#pengaturan-printer"
                  className="st-btn-outline"
                  style={{
                    minHeight: 34,
                    padding: "4px 10px",
                    fontSize: 12,
                    background: "#fff",
                  }}
                >
                  Atur Printer
                </Link>
              </div>
            </div>
          )}

          <div
            className="st-nota-actions-row no-print"
            style={{ marginTop: 14 }}
          >
            <button
              type="button"
              className="st-btn-primary"
              disabled={printingThermal}
              onClick={handleCetakThermal}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 18 }}
                aria-hidden="true"
              >
                bluetooth_connected
              </span>
              <span>{printingThermal ? "Mengirim..." : "Cetak Nota"}</span>
            </button>
            <button
              type="button"
              className="st-btn-outline"
              onClick={() => window.print()}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 18 }}
                aria-hidden="true"
              >
                print
              </span>
              <span>Cetak Browser</span>
            </button>
            <button
              type="button"
              className="st-btn-wa"
              disabled={sharingWa}
              onClick={handleShareWaGambar}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 18 }}
                aria-hidden="true"
              >
                share
              </span>
              <span>{sharingWa ? "Menyiapkan..." : "Kirim WA Gambar"}</span>
            </button>
            <button
              type="button"
              className="st-btn-soft"
              style={{ width: "auto" }}
              onClick={() => setShowThermalPreview((prev) => !prev)}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 18 }}
                aria-hidden="true"
              >
                receipt_long
              </span>
              <span>
                {showThermalPreview ? "Tampilan Nota Digital" : "Pratinjau Struk"}
              </span>
            </button>
          </div>

          {waImagePayload && (
            <WaNotaImageModal
              open={showWaModal}
              onClose={() => setShowWaModal(false)}
              payload={waImagePayload}
              initialImage={preGeneratedWaImage}
              initialNotice={waModalNotice}
              legacyWaText={buildWaNotaMessage({
                laundryName: identity.name,
                laundryAddress: identity.address,
                laundryPhone: identity.phone,
                laundryContact: identity.contact_info,
                customerName: nota.customer_name,
                customerPhone: resolvedPhone === "-" ? "" : resolvedPhone,
                orderNumber: nota.order_number,
                createdAt: nota.created_at,
                items: nota.items,
                total: Number(nota.total),
                paidAmount: resolvedPaidAmount,
                paymentStatus: nota.payment_status,
                estimatedDone: nota.estimated_done,
                notaUrl:
                  typeof window !== "undefined" ? window.location.href : "",
              })}
            />
          )}
        </>
      )}
    </main>
  );
}
