"use client";

import { useEffect, useState } from "react";
import {
  executeThermalPrint,
  getBleConnectionState,
  isAndroidBrowser,
  isWebBluetoothSupported,
  RAWBT_PLAYSTORE_URL,
  reconnectBlePrinter,
  scanAndConnectBlePrinter,
  type ThermalPrintResult,
} from "@/lib/bluetoothPrinter";
import type { ResolvedLaundryIdentity } from "@/lib/config";
import type { ThermalReceiptPayload } from "@/lib/escpos";
import {
  DEFAULT_PRINTER_SETTINGS,
  getPrintMethodLabel,
  loadPrinterSettings,
  savePrinterSettings,
  type PaperWidth,
  type PrinterSettings,
  type PrintMethod,
} from "@/lib/printer";
import ThermalReceipt from "@/components/ThermalReceipt";

export default function PrinterSettingsSection({
  identity,
  cashierName,
}: {
  identity: ResolvedLaundryIdentity;
  cashierName: string;
}) {
  const [settings, setSettings] = useState<PrinterSettings>(
    DEFAULT_PRINTER_SETTINGS
  );
  const [isAndroid, setIsAndroid] = useState(false);
  const [bleSupported, setBleSupported] = useState(false);
  const [busyScan, setBusyScan] = useState(false);
  const [busyTest, setBusyTest] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "info" | "warn" | "err";
    text: string;
    showPlayStore?: boolean;
    showBrowserFallback?: boolean;
  } | null>(null);
  const [, setConnTick] = useState(0);

  useEffect(() => {
    setSettings(loadPrinterSettings());
    setIsAndroid(isAndroidBrowser());
    setBleSupported(isWebBluetoothSupported());
  }, []);

  function updateSettings(patch: Partial<PrinterSettings>, notice?: string) {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      savePrinterSettings(next);
      return next;
    });
    if (notice) {
      setFeedback({ tone: "info", text: notice });
    }
  }

  function buildSamplePayload(): ThermalReceiptPayload {
    return {
      laundryName: identity.name,
      laundryCode: identity.code,
      laundryTagline: identity.tagline,
      laundryAddress: identity.address,
      laundryPhone: identity.phone,
      laundryContact: identity.contact_info,
      laundryLogoUrl: identity.logo_url,
      orderNumber: `${identity.code}-TES-001`,
      createdAt: new Date().toISOString(),
      customerName: "Pelanggan Tes",
      customerPhone: identity.phone || "081234567890",
      items: [
        {
          service_name: "Cuci Komplit 3 Hari",
          unit: "kg",
          qty: 3,
          price: 8000,
          subtotal: 24000,
        },
        {
          service_name: "Bed Cover Besar",
          unit: "pcs",
          qty: 1,
          price: 25000,
          subtotal: 25000,
        },
      ],
      total: 49000,
      paidAmount: 50000,
      paymentStatus: "lunas",
      cashierName,
      notes: "Cetak tes printer thermal",
    };
  }

  async function handleTestPrint(overrideMethod?: PrintMethod) {
    setBusyTest(true);
    setFeedback(null);
    const activeSettings: PrinterSettings = overrideMethod
      ? { ...settings, method: overrideMethod }
      : settings;

    const res: ThermalPrintResult = await executeThermalPrint(
      buildSamplePayload(),
      {
        overrideSettings: activeSettings,
        onBrowserPrint: () => window.print(),
      }
    );
    setBusyTest(false);
    setConnTick((t) => t + 1);

    if (res.status === "rawbt_missing" || res.status === "not_android") {
      setFeedback({
        tone: "warn",
        text: res.message,
        showPlayStore: res.status === "rawbt_missing",
        showBrowserFallback: true,
      });
      return;
    }

    if (res.status === "ble_error" || res.status === "error") {
      setFeedback({
        tone: "err",
        text: res.message,
        showBrowserFallback: true,
      });
      return;
    }

    setFeedback({
      tone: "info",
      text: res.message,
    });
  }

  async function handleScanBle() {
    setBusyScan(true);
    setFeedback(null);
    const res = await scanAndConnectBlePrinter();
    setBusyScan(false);
    setSettings(loadPrinterSettings());
    setConnTick((t) => t + 1);
    setFeedback({
      tone: res.ok ? "info" : "warn",
      text: res.message,
    });
  }

  async function handleReconnectBle(id: string) {
    setBusyScan(true);
    setFeedback(null);
    const res = await reconnectBlePrinter(id);
    setBusyScan(false);
    setConnTick((t) => t + 1);
    setFeedback({
      tone: res.ok ? "info" : "warn",
      text: res.message,
    });
  }

  function handleSetDefaultBle(id: string) {
    updateSettings(
      { defaultBlePrinterId: id },
      "Printer BLE default perangkat diperbarui."
    );
  }

  function handleRemoveBle(id: string) {
    const remaining = settings.savedBlePrinters.filter((p) => p.id !== id);
    const nextDefault =
      settings.defaultBlePrinterId === id
        ? remaining[0]?.id ?? ""
        : settings.defaultBlePrinterId;
    updateSettings(
      {
        savedBlePrinters: remaining,
        defaultBlePrinterId: nextDefault,
      },
      "Printer BLE dihapus dari daftar tersimpan."
    );
  }

  const samplePayload = buildSamplePayload();

  return (
    <>
      <section
        id="pengaturan-printer"
        className="st-card no-print"
        style={{ display: "flex", flexDirection: "column", gap: 14 }}
      >
        <div className="st-section-head">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="st-quick-tile-icon">
              <span className="material-symbols-outlined" aria-hidden="true">
                print
              </span>
            </div>
            <div>
              <h2 className="st-section-h2">
                Pengaturan <span>Printer Thermal Bluetooth</span>
              </h2>
              <span className="st-section-hint">
                Disimpan lokal di perangkat kasir ini (tanpa mengubah database)
              </span>
            </div>
          </div>

          <span className="st-badge-tag st-badge-teal">
            Aktif: {getPrintMethodLabel(settings.method)} · {settings.paperWidth}{" "}
            mm
          </span>
        </div>

        {/* Status Kompatibilitas Perangkat */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            alignItems: "center",
          }}
        >
          <span className="st-badge-tag">
            Perangkat: {isAndroid ? "HP Android" : "Non-Android (Desktop/Lainnya)"}
          </span>
          <span
            className={
              bleSupported ? "st-badge-tag st-badge-teal" : "st-badge-tag"
            }
          >
            Web Bluetooth BLE:{" "}
            {bleSupported ? "Tersedia (Chrome HTTPS)" : "Tidak tersedia di browser ini"}
          </span>
        </div>

        {/* Pilihan Metode Cetak */}
        <div>
          <span className="st-field-label" style={{ display: "block", marginBottom: 6 }}>
            Metode Cetak Nota Utama
          </span>
          <div className="st-grid-3">
            {(
              [
                {
                  id: "rawbt",
                  title: "RawBT Bluetooth (Rekomendasi)",
                  desc: "Untuk HP Android Chrome. Mendukung hampir semua printer Bluetooth Classic (SPP) & BLE.",
                  badge: "Utama",
                },
                {
                  id: "web_bluetooth",
                  title: "Web Bluetooth (BLE)",
                  desc: "Koneksi langsung Chrome Android HTTPS tanpa aplikasi tambahan. Khusus printer BLE.",
                  badge: "Alternatif BLE",
                },
                {
                  id: "browser",
                  title: "Cetak Browser",
                  desc: "Dialog cetak standar browser (window.print). Berfungsi di HP maupun laptop.",
                  badge: "Fallback",
                },
              ] as const
            ).map((opt) => {
              const active = settings.method === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    updateSettings(
                      { method: opt.id },
                      `Metode cetak disimpan: ${opt.title} (${settings.paperWidth} mm).`
                    )
                  }
                  style={{
                    textAlign: "left",
                    padding: 12,
                    borderRadius: 12,
                    border: active
                      ? "2px solid var(--st-primary)"
                      : "1px solid var(--st-outline-variant)",
                    background: active ? "#eff6ff" : "#ffffff",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <strong
                      style={{
                        fontSize: 14,
                        color: active ? "var(--st-primary)" : "var(--st-on-surface)",
                      }}
                    >
                      {opt.title}
                    </strong>
                    <span className={active ? "st-badge-tag st-badge-teal" : "st-badge-tag"}>
                      {opt.badge}
                    </span>
                  </div>
                  <span className="st-section-hint" style={{ fontSize: 12 }}>
                    {opt.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Ukuran Kertas & Logo */}
        <div className="st-grid-2">
          <div className="st-field">
            <span className="st-field-label">Ukuran Kertas Thermal</span>
            <div style={{ display: "flex", gap: 8 }}>
              {(["58", "80"] as PaperWidth[]).map((w) => {
                const active = settings.paperWidth === w;
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() =>
                      updateSettings(
                        { paperWidth: w },
                        `Ukuran kertas diubah menjadi ${w} mm.`
                      )
                    }
                    className={active ? "st-btn-primary" : "st-btn-outline"}
                    style={{ flex: 1, minHeight: 42 }}
                  >
                    {w} mm ({w === "58" ? "32 kolom" : "48 kolom"})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="st-field">
            <span className="st-field-label">Logo Laundry pada Struk</span>
            <div style={{ display: "flex", gap: 8 }}>
              {[
                { val: true, label: "Tampilkan Logo Bulat" },
                { val: false, label: "Tanpa Logo (Teks Saja)" },
              ].map((opt) => {
                const active = settings.showLogo === opt.val;
                return (
                  <button
                    key={String(opt.val)}
                    type="button"
                    onClick={() =>
                      updateSettings(
                        { showLogo: opt.val },
                        opt.val
                          ? "Logo bulat diaktifkan pada nota thermal."
                          : "Logo dinonaktifkan (cetak teks lebih cepat)."
                      )
                    }
                    className={active ? "st-btn-primary" : "st-btn-outline"}
                    style={{ flex: 1, minHeight: 42, fontSize: 13 }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Manajemen Printer Bluetooth */}
        <div
          style={{
            padding: 12,
            borderRadius: 12,
            background: "var(--st-surface)",
            border: "1px solid var(--st-outline-variant)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div className="st-section-head">
            <div>
              <strong style={{ fontSize: 14 }}>
                Perangkat Printer Bluetooth
              </strong>
              <div className="st-section-hint">
                {settings.method === "rawbt"
                  ? "Pada mode RawBT, pilih & hubungkan printer Bluetooth Classic (SPP) langsung di aplikasi RawBT HP Anda."
                  : "Pindai printer thermal BLE melalui pemilih perangkat Chrome Android dan simpan sebagai printer default."}
              </div>
            </div>
            <button
              type="button"
              className="st-btn-outline"
              style={{ width: "auto", minHeight: 38 }}
              disabled={busyScan || !bleSupported}
              onClick={handleScanBle}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 18 }}
                aria-hidden="true"
              >
                bluetooth_searching
              </span>
              <span>
                {busyScan
                  ? "Memindai..."
                  : "Cari & Hubungkan Printer BLE"}
              </span>
            </button>
          </div>

          {settings.savedBlePrinters.length === 0 ? (
            <div className="st-section-hint" style={{ margin: 0 }}>
              Belum ada printer BLE tersimpan. Jika printer Anda memakai
              Bluetooth Classic (SPP), cukup gunakan metode{" "}
              <strong>RawBT Bluetooth</strong>.
            </div>
          ) : (
            <div className="st-extra-list">
              {settings.savedBlePrinters.map((p) => {
                const isDefault = settings.defaultBlePrinterId === p.id;
                const connected = getBleConnectionState(p.id);
                return (
                  <div className="st-extra-row" key={p.id}>
                    <div style={{ minWidth: 140 }}>
                      <div className="st-nota-item-name">
                        {p.name}{" "}
                        {isDefault && (
                          <span className="st-badge-tag st-badge-teal">
                            Default
                          </span>
                        )}
                      </div>
                      <div className="st-section-hint">
                        Status:{" "}
                        {connected
                          ? "Terhubung di sesi ini"
                          : "Siap dihubungkan ulang"}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {!isDefault && (
                        <button
                          type="button"
                          className="st-btn-outline"
                          style={{ minHeight: 34, padding: "4px 10px", fontSize: 12 }}
                          onClick={() => handleSetDefaultBle(p.id)}
                        >
                          Jadikan Default
                        </button>
                      )}
                      <button
                        type="button"
                        className="st-btn-outline"
                        style={{ minHeight: 34, padding: "4px 10px", fontSize: 12 }}
                        onClick={() => handleReconnectBle(p.id)}
                        disabled={busyScan}
                      >
                        Hubungkan
                      </button>
                      <button
                        type="button"
                        className="st-btn-outline"
                        style={{
                          minHeight: 34,
                          padding: "4px 10px",
                          fontSize: 12,
                          color: "#93000a",
                        }}
                        onClick={() => handleRemoveBle(p.id)}
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Feedback Uji Cetak / Koneksi */}
        {feedback && (
          <div
            className={
              feedback.tone === "err"
                ? "st-feedback-err"
                : feedback.tone === "warn"
                  ? "st-feedback-err"
                  : "st-feedback-ok"
            }
            role={feedback.tone === "info" ? "status" : "alert"}
            style={{
              flexDirection: "column",
              alignItems: "flex-start",
              gap: 8,
            }}
          >
            <span>{feedback.text}</span>
            {(feedback.showPlayStore || feedback.showBrowserFallback) && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {feedback.showPlayStore && (
                  <a
                    href={RAWBT_PLAYSTORE_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="st-btn-outline"
                    style={{ minHeight: 36, fontSize: 12, background: "#fff" }}
                  >
                    Pasang RawBT (Play Store)
                  </a>
                )}
                {feedback.showBrowserFallback && (
                  <button
                    type="button"
                    className="st-btn-outline"
                    style={{ minHeight: 36, fontSize: 12, background: "#fff" }}
                    onClick={() => handleTestPrint("browser")}
                  >
                    Gunakan Cetak Browser
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Tombol Cetak Tes & Panduan */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            alignItems: "center",
          }}
        >
          <button
            type="button"
            className="st-btn-primary"
            style={{ width: "auto" }}
            disabled={busyTest}
            onClick={() => handleTestPrint()}
          >
            <span
              className="material-symbols-outlined"
              style={{ fontSize: 18 }}
              aria-hidden="true"
            >
              receipt
            </span>
            <span>
              {busyTest
                ? "Menyiapkan Cetak Tes..."
                : `Cetak Tes (${getPrintMethodLabel(settings.method)})`}
            </span>
          </button>

          <button
            type="button"
            className="st-btn-outline"
            onClick={() => handleTestPrint("browser")}
          >
            <span
              className="material-symbols-outlined"
              style={{ fontSize: 18 }}
              aria-hidden="true"
            >
              print
            </span>
            <span>Cetak Tes Browser</span>
          </button>

          <button
            type="button"
            className="st-btn-soft"
            style={{ width: "auto" }}
            onClick={() => setShowGuide((v) => !v)}
          >
            <span>
              {showGuide
                ? "Tutup Panduan RawBT"
                : "Panduan Instalasi & Pakai RawBT"}
            </span>
          </button>
        </div>

        {showGuide && (
          <div
            style={{
              padding: 14,
              borderRadius: 12,
              background: "var(--st-surface)",
              border: "1px solid var(--st-outline-variant)",
              fontSize: 13,
              lineHeight: 1.6,
            }}
          >
            <strong style={{ display: "block", marginBottom: 6 }}>
              Cara Pasang &amp; Hubungkan RawBT di HP Android:
            </strong>
            <ol style={{ margin: "0 0 10px", paddingLeft: 18 }}>
              <li>
                Pasang aplikasi <strong>RawBT Print Service</strong> dari Google
                Play Store (
                <a
                  href={RAWBT_PLAYSTORE_URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  buka Play Store
                </a>
                ).
              </li>
              <li>
                Nyalakan printer thermal dan lakukan <strong>Pair Bluetooth</strong>{" "}
                terlebih dahulu lewat <em>Pengaturan Bluetooth HP Android</em>{" "}
                (PIN umum: <code>0000</code> atau <code>1234</code>).
              </li>
              <li>
                Buka aplikasi <strong>RawBT</strong> → masuk ke{" "}
                <strong>Pengaturan / Settings → Connection → Bluetooth</strong>{" "}
                → pilih nama printer Anda, lalu uji cetak di dalam RawBT.
              </li>
              <li>
                Pastikan lebar kertas di RawBT disamakan dengan pengaturan di
                sini (<strong>58 mm</strong> atau <strong>80 mm</strong>).
              </li>
              <li>
                Buka aplikasi kasir ini melalui <strong>Google Chrome</strong>,
                lalu klik <strong>Cetak Tes</strong>. Bila Chrome menanyakan
                izin membuka aplikasi RawBT, pilih <strong>Buka / Izinkan</strong>.
              </li>
            </ol>
            <div className="st-section-hint" style={{ margin: 0 }}>
              <strong>Catatan lisensi RawBT:</strong> RawBT versi gratis
              berfungsi penuh namun menambahkan teks keterangan singkat di bagian
              bawah struk. Untuk menghilangkan teks tersebut, tersedia lisensi
              resmi di dalam aplikasi RawBT.
            </div>
          </div>
        )}
      </section>

      <ThermalReceipt
        className="st-thermal-print-only"
        laundryName={samplePayload.laundryName}
        laundryCode={samplePayload.laundryCode}
        laundryTagline={samplePayload.laundryTagline}
        laundryAddress={samplePayload.laundryAddress}
        laundryPhone={samplePayload.laundryPhone}
        laundryContact={samplePayload.laundryContact}
        laundryLogoUrl={samplePayload.laundryLogoUrl}
        createdAt={samplePayload.createdAt}
        orderNumber={samplePayload.orderNumber}
        customerName={samplePayload.customerName}
        customerPhone={samplePayload.customerPhone}
        items={samplePayload.items}
        total={samplePayload.total}
        paidAmount={samplePayload.paidAmount}
        paymentStatus={samplePayload.paymentStatus}
        cashierName={samplePayload.cashierName}
        notes={samplePayload.notes}
      />
    </>
  );
}
