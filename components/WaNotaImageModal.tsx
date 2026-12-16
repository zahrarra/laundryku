"use client";

import { useCallback, useEffect, useState } from "react";
import { linkWa } from "@/lib/format";
import {
  buildWaImageCaption,
  canShareNotaFile,
  downloadNotaImageFile,
  generateNotaImage,
  shareNotaImageDirect,
  type GeneratedNotaImage,
  type NotaImagePayload,
} from "@/lib/notaImage";

export interface WaNotaImageModalProps {
  open: boolean;
  onClose: () => void;
  payload: NotaImagePayload | null;
  legacyWaText?: string;
  initialImage?: GeneratedNotaImage | null;
  initialNotice?: { tone: "info" | "warn" | "err"; text: string } | null;
}

export default function WaNotaImageModal({
  open,
  onClose,
  payload,
  legacyWaText,
  initialImage = null,
  initialNotice = null,
}: WaNotaImageModalProps) {
  const [generated, setGenerated] = useState<GeneratedNotaImage | null>(null);
  const [generating, setGenerating] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [canShareFiles, setCanShareFiles] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    tone: "info" | "warn" | "err";
    text: string;
  } | null>(null);

  const renderPreview = useCallback(async (target: NotaImagePayload) => {
    setGenerating(true);
    setStatusNotice(null);
    try {
      const img = await generateNotaImage(target);
      const caption = buildWaImageCaption(target);
      setGenerated(img);
      setCanShareFiles(canShareNotaFile(img.file, caption));
    } catch (err) {
      setGenerated(null);
      setStatusNotice({
        tone: "err",
        text:
          "Gagal membuat gambar nota: " +
          (err instanceof Error ? err.message : String(err)),
      });
    } finally {
      setGenerating(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !payload) {
      setGenerated(null);
      setStatusNotice(null);
      return;
    }
    const fixedCaption = buildWaImageCaption(payload);
    if (initialImage) {
      setGenerated(initialImage);
      setCanShareFiles(canShareNotaFile(initialImage.file, fixedCaption));
      setStatusNotice(initialNotice);
      return;
    }
    setStatusNotice(initialNotice);
    void renderPreview(payload);
  }, [open, payload, initialImage, initialNotice, renderPreview]);

  if (!open || !payload) return null;

  const caption = buildWaImageCaption(payload);
  const customerPhone = (payload.customerPhone || "").trim();

  async function handleCopyPhone() {
    if (!customerPhone) return;
    try {
      await navigator.clipboard.writeText(customerPhone);
      setStatusNotice({
        tone: "info",
        text: "Nomor WhatsApp pelanggan disalin.",
      });
    } catch {
      setStatusNotice({
        tone: "warn",
        text: "Tidak dapat menyalin nomor secara otomatis.",
      });
    }
  }

  async function handleShareImage() {
    if (!generated || !payload) return;
    setSharing(true);
    const res = await shareNotaImageDirect(payload, generated);
    setSharing(false);
    setGenerated(res.image);

    if (res.status === "unsupported") {
      setCanShareFiles(false);
      setStatusNotice({ tone: "warn", text: res.message });
      return;
    }
    if (res.status === "cancelled" || res.status === "gesture_expired") {
      setStatusNotice({ tone: "warn", text: res.message });
      return;
    }
    if (res.status === "error") {
      setStatusNotice({ tone: "err", text: res.message });
      return;
    }
    setStatusNotice({ tone: "info", text: res.message });
  }

  function handleDownloadImage() {
    if (!generated) return;
    downloadNotaImageFile(generated);
    setStatusNotice({
      tone: "info",
      text: `Gambar "${generated.file.name}" diunduh. Kirim gambar tersebut ke WhatsApp pelanggan.`,
    });
  }

  return (
    <div
      className="st-wa-modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-modal-title"
      onClick={onClose}
    >
      <div className="st-wa-modal" onClick={(e) => e.stopPropagation()}>
        <div className="st-wa-modal-head">
          <div>
            <h2
              id="wa-modal-title"
              className="st-section-h2"
              style={{ fontSize: 18 }}
            >
              Nota Gambar <span>WhatsApp</span>
            </h2>
            <p className="st-section-hint" style={{ margin: "2px 0 0" }}>
              Nota {payload.orderNumber} · {payload.customerName || "Pelanggan"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau"
            className="st-btn-outline"
            style={{ minHeight: 36, padding: "4px 10px" }}
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="st-wa-modal-body">
          {/* Info Tujuan WhatsApp Pelanggan */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 10,
              background: "var(--st-surface)",
              border: "1px solid var(--st-outline-variant)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <div>
              <div className="st-section-hint" style={{ fontSize: 11 }}>
                Penerima WhatsApp
              </div>
              <strong className="tabular-nums" style={{ fontSize: 14 }}>
                {payload.customerName || "Pelanggan"} ·{" "}
                {customerPhone || "Nomor belum diisi"}
              </strong>
            </div>
            {customerPhone && (
              <button
                type="button"
                className="st-btn-outline"
                style={{ minHeight: 32, padding: "4px 10px", fontSize: 12 }}
                onClick={handleCopyPhone}
              >
                Salin No. WA
              </button>
            )}
          </div>

          {/* Pratinjau Gambar Nota */}
          <div className="st-wa-preview-box">
            {generating ? (
              <p className="st-section-hint" style={{ margin: "24px 0" }}>
                Membuat gambar nota PNG...
              </p>
            ) : generated ? (
              <img
                src={generated.dataUrl}
                alt={`Pratinjau Nota ${payload.orderNumber}`}
                className="st-wa-preview-img"
              />
            ) : (
              <div style={{ padding: 16, textAlign: "center" }}>
                <p className="st-section-hint" style={{ margin: "0 0 8px" }}>
                  Gambar nota belum tersedia.
                </p>
                <button
                  type="button"
                  className="st-btn-outline"
                  onClick={() => void renderPreview(payload)}
                >
                  Buat Ulang Gambar
                </button>
              </div>
            )}
          </div>

          {/* Caption Otomatis (Template Tetap) */}
          <div className="st-field">
            <span className="st-field-label">
              Caption Otomatis (dikirim bersama gambar)
            </span>
            <pre
              style={{
                margin: 0,
                padding: "10px 12px",
                borderRadius: 10,
                border: "1px solid var(--st-outline-variant)",
                background: "var(--st-surface)",
                fontFamily: "var(--st-font-body)",
                fontSize: 12.5,
                lineHeight: 1.5,
                whiteSpace: "pre-wrap",
                color: "var(--st-on-surface)",
              }}
            >
              {caption}
            </pre>
          </div>

          {!canShareFiles && !generating && generated && (
            <div className="st-feedback-err" style={{ fontSize: 12 }}>
              Browser atau perangkat ini tidak mendukung berbagi file gambar
              langsung lewat Web Share API. Unduh gambar nota lalu tekan{" "}
              <strong>Buka WhatsApp + Caption</strong> untuk mengirim ke
              pelanggan.
            </div>
          )}

          {statusNotice && (
            <div
              className={
                statusNotice.tone === "info"
                  ? "st-feedback-ok"
                  : "st-feedback-err"
              }
              role={statusNotice.tone === "info" ? "status" : "alert"}
              style={{ fontSize: 13 }}
            >
              <span>{statusNotice.text}</span>
            </div>
          )}
        </div>

        <div className="st-wa-modal-foot">
          {canShareFiles && generated && (
            <button
              type="button"
              className="st-btn-wa"
              disabled={sharing || generating}
              onClick={handleShareImage}
              style={{ width: "100%" }}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 18 }}
                aria-hidden="true"
              >
                share
              </span>
              <span>
                {sharing
                  ? "Membuka Share Android..."
                  : "Kirim Gambar + Caption (Share Android)"}
              </span>
            </button>
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: 8,
            }}
          >
            <button
              type="button"
              className={canShareFiles ? "st-btn-outline" : "st-btn-primary"}
              disabled={!generated || generating}
              onClick={handleDownloadImage}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 18 }}
                aria-hidden="true"
              >
                download
              </span>
              <span>Unduh Gambar</span>
            </button>

            <a
              className={canShareFiles ? "st-btn-outline" : "st-btn-wa"}
              href={linkWa(customerPhone, caption)}
              target="_blank"
              rel="noreferrer"
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 18 }}
                aria-hidden="true"
              >
                chat
              </span>
              <span>Buka WhatsApp + Caption</span>
            </a>
          </div>

          <div
            style={{
              display: "flex",
              gap: 8,
              justifyContent: "space-between",
              flexWrap: "wrap",
            }}
          >
            {legacyWaText && (
              <a
                className="st-btn-soft"
                href={linkWa(customerPhone, legacyWaText)}
                target="_blank"
                rel="noreferrer"
                style={{ flex: 1, minHeight: 38, fontSize: 12 }}
              >
                Kirim WA
              </a>
            )}
            <button
              type="button"
              className="st-btn-outline"
              onClick={onClose}
              style={{ flex: "0 1 auto", minHeight: 38, fontSize: 12 }}
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
