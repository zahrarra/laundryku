"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import ThermalReceipt from "@/components/ThermalReceipt";
import WaNotaImageModal from "@/components/WaNotaImageModal";
import {
  shareNotaImageDirect,
  type GeneratedNotaImage,
  type NotaImagePayload,
} from "@/lib/notaImage";
import { useAuth } from "@/lib/useAuth";
import { supabase } from "@/lib/supabase";
import { linkWa, rupiah, tanggal, tanggalWaktu } from "@/lib/format";
import {
  STATUS_LABEL,
  STATUS_ORDER,
  type Order,
  type OrderStatus,
  type PaymentStatus,
} from "@/lib/types";
import { formatUnitLabel } from "@/lib/pricing";
import { buildWaNotaMessage, buildWaSelesaiMessage } from "@/lib/nota";
import { resolveLaundryIdentity } from "@/lib/config";
import {
  executeThermalPrint,
  RAWBT_PLAYSTORE_URL,
  type ThermalPrintResult,
} from "@/lib/bluetoothPrinter";
import { loadThermalMeta, saveThermalMeta } from "@/lib/thermal";

export default function DaftarOrder() {
  const auth = useAuth();
  const identity = resolveLaundryIdentity(auth.laundry);
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<"semua" | OrderStatus>("semua");
  const [filterBayar, setFilterBayar] = useState<"semua" | PaymentStatus>(
    "semua"
  );
  const [cari, setCari] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [printingId, setPrintingId] = useState<string | null>(null);
  const [sharingWaId, setSharingWaId] = useState<string | null>(null);
  const [activePrintOrder, setActivePrintOrder] = useState<Order | null>(null);
  const [waImageOrder, setWaImageOrder] = useState<Order | null>(null);
  const [waModalInitImage, setWaModalInitImage] =
    useState<GeneratedNotaImage | null>(null);
  const [waModalInitNotice, setWaModalInitNotice] = useState<{
    tone: "info" | "warn" | "err";
    text: string;
  } | null>(null);
  const [printBanner, setPrintBanner] = useState<{
    tone: "info" | "warn" | "err";
    text: string;
    showPlayStore?: boolean;
    showBrowserFallback?: boolean;
  } | null>(null);

  const muat = useCallback(async () => {
    if (!supabase || !auth.profile) return;
    const { data, error } = await supabase
      .from("orders")
      .select("*, customers(name, phone), order_items(*)")
      .eq("laundry_id", auth.profile.laundry_id)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) setError(error.message);
    else setOrders((data as Order[]) ?? []);
  }, [auth.profile]);

  useEffect(() => {
    muat();
  }, [muat]);

  async function ubahStatus(order: Order, status: OrderStatus) {
    if (!supabase) return;
    setError("");
    const { error } = await supabase
      .from("orders")
      .update({ status })
      .eq("id", order.id);
    if (error) setError(error.message);
    else {
      setToast(
        `Status ${order.order_number} diperbarui menjadi "${STATUS_LABEL[status]}".`
      );
      muat();
    }
  }

  async function ubahBayar(order: Order, payment_status: PaymentStatus) {
    if (!supabase) return;
    setError("");
    const { error } = await supabase
      .from("orders")
      .update({ payment_status })
      .eq("id", order.id);
    if (error) setError(error.message);
    else {
      setToast(
        `Pembayaran ${order.order_number} ditandai ${payment_status === "lunas" ? "Lunas" : "Belum lunas"}.`
      );
      muat();
    }
  }

  const counts = useMemo(() => {
    const map: Record<OrderStatus, number> = {
      diterima: 0,
      proses: 0,
      selesai: 0,
      diambil: 0,
    };
    orders.forEach((o) => {
      if (o.status in map) map[o.status] += 1;
    });
    return map;
  }, [orders]);

  const belumLunasCount = useMemo(
    () => orders.filter((o) => o.payment_status === "belum_lunas").length,
    [orders]
  );

  const tampil = orders.filter((o) => {
    if (filter !== "semua" && o.status !== filter) return false;
    if (filterBayar !== "semua" && o.payment_status !== filterBayar)
      return false;
    if (!cari.trim()) return true;
    const q = cari.toLowerCase();
    return (
      o.order_number.toLowerCase().includes(q) ||
      (o.customers?.name ?? "").toLowerCase().includes(q) ||
      (o.customers?.phone ?? "").includes(q)
    );
  });

  function siapkanThermalCache(o: Order) {
    const existing = loadThermalMeta(o.public_token);
    if (existing?.customerPhone && existing.paidAmount !== undefined) return;
    saveThermalMeta({
      token: o.public_token,
      orderNumber: o.order_number,
      customerPhone: o.customers?.phone ?? existing?.customerPhone ?? "",
      paidAmount:
        o.paid_amount !== undefined
          ? Number(o.paid_amount)
          : existing?.paidAmount !== undefined
            ? existing.paidAmount
            : o.payment_status === "lunas"
              ? Number(o.total)
              : 0,
      cashierName: existing?.cashierName || auth.profile?.name || "Kasir",
    });
  }

  function resolveOrderPaidAmount(o: Order): number {
    const cached = loadThermalMeta(o.public_token);
    if (o.paid_amount !== undefined && o.paid_amount !== null) {
      return Number(o.paid_amount);
    }
    if (cached?.paidAmount !== undefined) return cached.paidAmount;
    return o.payment_status === "lunas" ? Number(o.total) : 0;
  }

  function buildOrderImagePayload(o: Order): NotaImagePayload {
    return {
      laundryName: identity.name,
      laundryCode: identity.code,
      laundryLogoUrl: identity.logo_url,
      laundryAddress: identity.address,
      laundryPhone: identity.phone,
      laundryContact: identity.contact_info,
      orderNumber: o.order_number,
      createdAt: o.created_at,
      customerName: o.customers?.name ?? "Pelanggan Umum",
      customerPhone: o.customers?.phone ?? "",
      items: (o.order_items ?? []).map((i) => ({
        service_name: i.service_name,
        unit: i.unit,
        qty: Number(i.qty),
        price: Number(i.price),
        subtotal: Number(i.subtotal),
      })),
      total: Number(o.total),
      paidAmount: resolveOrderPaidAmount(o),
      paymentStatus: o.payment_status,
      orderStatus: o.status,
      estimatedDone: o.estimated_done,
      cashierName:
        loadThermalMeta(o.public_token)?.cashierName ||
        auth.profile?.name ||
        "Kasir",
      notes: o.notes,
    };
  }

  async function handleShareWaOrder(o: Order) {
    siapkanThermalCache(o);
    setSharingWaId(o.id);
    setPrintBanner(null);
    const payload = buildOrderImagePayload(o);
    const res = await shareNotaImageDirect(payload);
    setSharingWaId(null);

    if (res.status === "shared") {
      setPrintBanner({
        tone: "info",
        text: `${o.order_number}: ${res.message}`,
      });
      return;
    }
    if (res.status === "cancelled") {
      setPrintBanner({
        tone: "warn",
        text: `${o.order_number}: ${res.message}`,
      });
      return;
    }
    setWaModalInitImage(res.image);
    setWaModalInitNotice({
      tone: res.status === "error" ? "err" : "warn",
      text: res.message,
    });
    setWaImageOrder(o);
  }

  async function cetakUlangOrder(o: Order, forceBrowser = false) {
    siapkanThermalCache(o);
    setActivePrintOrder(o);
    if (forceBrowser) {
      setTimeout(() => window.print(), 80);
      return;
    }
    setPrintingId(o.id);
    setPrintBanner(null);

    const cached = loadThermalMeta(o.public_token);
    const paidAmount = resolveOrderPaidAmount(o);
    const cashierName =
      cached?.cashierName || auth.profile?.name || "Kasir";

    const res: ThermalPrintResult = await executeThermalPrint(
      {
        laundryName: identity.name,
        laundryCode: identity.code,
        laundryTagline: identity.tagline,
        laundryAddress: identity.address,
        laundryPhone: identity.phone,
        laundryContact: identity.contact_info,
        laundryLogoUrl: identity.logo_url,
        orderNumber: o.order_number,
        createdAt: o.created_at,
        customerName: o.customers?.name ?? "Pelanggan Umum",
        customerPhone: o.customers?.phone ?? "",
        items: (o.order_items ?? []).map((i) => ({
          service_name: i.service_name,
          unit: i.unit,
          qty: Number(i.qty),
          price: Number(i.price),
          subtotal: Number(i.subtotal),
        })),
        total: Number(o.total),
        paidAmount,
        paymentStatus: o.payment_status,
        orderStatus: o.status,
        estimatedDone: o.estimated_done,
        cashierName,
        notes: o.notes,
      },
      {
        onBrowserPrint: () => {
          setTimeout(() => window.print(), 80);
        },
      }
    );

    setPrintingId(null);
    if (res.status === "browser_opened") return;
    if (res.status === "rawbt_missing" || res.status === "not_android") {
      setPrintBanner({
        tone: "warn",
        text: `${o.order_number}: ${res.message}`,
        showPlayStore: res.status === "rawbt_missing",
        showBrowserFallback: true,
      });
      return;
    }
    if (res.status === "ble_error" || res.status === "error") {
      setPrintBanner({
        tone: "err",
        text: `${o.order_number}: ${res.message}`,
        showBrowserFallback: true,
      });
      return;
    }
    setPrintBanner({
      tone: "info",
      text: `${o.order_number}: ${res.message}`,
    });
  }

  function pesanNota(o: Order): string {
    const notaUrl = `${window.location.origin}/nota/${o.public_token}`;
    return buildWaNotaMessage({
      laundryName: identity.name,
      laundryAddress: identity.address,
      laundryPhone: identity.phone,
      laundryContact: identity.contact_info,
      customerName: o.customers?.name ?? "",
      orderNumber: o.order_number,
      createdAt: o.created_at,
      items: o.order_items ?? [],
      total: Number(o.total),
      paymentStatus: o.payment_status,
      estimatedDone: o.estimated_done,
      notaUrl,
    });
  }

  function pesanSelesai(o: Order): string {
    const notaUrl = `${window.location.origin}/nota/${o.public_token}`;
    return buildWaSelesaiMessage({
      laundryName: identity.name,
      customerName: o.customers?.name ?? "",
      orderNumber: o.order_number,
      createdAt: o.created_at,
      total: Number(o.total),
      paymentStatus: o.payment_status,
      notaUrl,
    });
  }

  function nextStatusAction(
    o: Order
  ): { label: string; target: OrderStatus; outline?: boolean } | null {
    if (o.status === "diterima")
      return { label: "Proses", target: "proses" };
    if (o.status === "proses")
      return { label: "Tandai Selesai", target: "selesai" };
    if (o.status === "selesai")
      return { label: "Tandai Diambil", target: "diambil", outline: true };
    return null;
  }

  return (
    <Shell auth={auth}>
      <div className="no-print st-status-page">
      {/* Workspace Title & Filter Chips */}
      <div className="st-page-head">
        <div>
          <span className="st-eyebrow-pill">ANTREAN &amp; NOTIFIKASI WA</span>
          <h1 className="st-display-title">
            Kelola <span>Status Cucian</span>
          </h1>
          <p className="st-page-subtitle">
            Perbarui status cucian dari Diterima, Diproses, Selesai, hingga
            Diambil dan kabari pelanggan langsung lewat WhatsApp.
          </p>
        </div>

        <Link
          href="/order/baru"
          className="st-btn-primary"
          style={{ width: "auto" }}
        >
          <span
            className="material-symbols-outlined"
            style={{ fontSize: 18 }}
            aria-hidden="true"
          >
            add_circle
          </span>
          <span>Input Order Baru</span>
        </Link>
      </div>

      {/* 4 Status KPI Cards */}
      <section className="st-grid-4" style={{ marginBottom: 18 }}>
        <article className="st-stat-card-rich">
          <div>
            <span className="st-kpi-label">DITERIMA &amp; DIPROSES</span>
            <div
              className="st-kpi-value tabular-nums"
              style={{ color: "var(--st-primary)", marginTop: 4 }}
            >
              {counts.diterima + counts.proses} Cucian
            </div>
            <span className="st-kpi-sub tabular-nums">
              {counts.diterima} diterima · {counts.proses} diproses
            </span>
          </div>
          <div className="st-stat-icon-box st-stat-icon-blue">
            <span className="material-symbols-outlined" aria-hidden="true">
              local_laundry_service
            </span>
          </div>
        </article>

        <article className="st-stat-card-rich">
          <div>
            <span className="st-kpi-label">SELESAI · SIAP WA</span>
            <div
              className="st-kpi-value tabular-nums"
              style={{ color: "var(--st-secondary)", marginTop: 4 }}
            >
              {counts.selesai} Cucian
            </div>
            <span className="st-kpi-sub">Siap diambil pelanggan</span>
          </div>
          <div className="st-stat-icon-box st-stat-icon-teal">
            <span className="material-symbols-outlined" aria-hidden="true">
              mark_chat_read
            </span>
          </div>
        </article>

        <article className="st-stat-card-rich">
          <div>
            <span className="st-kpi-label">SUDAH DIAMBIL</span>
            <div className="st-kpi-value tabular-nums" style={{ marginTop: 4 }}>
              {counts.diambil} Cucian
            </div>
            <span className="st-kpi-sub">Selesai &amp; diserahkan</span>
          </div>
          <div className="st-stat-icon-box st-stat-icon-navy">
            <span className="material-symbols-outlined" aria-hidden="true">
              task_alt
            </span>
          </div>
        </article>

        <article className="st-stat-card-rich">
          <div>
            <span className="st-kpi-label">BELUM LUNAS</span>
            <div
              className="st-kpi-value tabular-nums"
              style={{ color: "#93000a", marginTop: 4 }}
            >
              {belumLunasCount} Order
            </div>
            <span className="st-kpi-sub">Menunggu pelunasan</span>
          </div>
          <div className="st-stat-icon-box st-stat-icon-warn">
            <span className="material-symbols-outlined" aria-hidden="true">
              payments
            </span>
          </div>
        </article>
      </section>

      {/* Search & Filter Bar */}
      <div
        className="st-card"
        style={{ display: "flex", flexDirection: "column", gap: 12 }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            alignItems: "center",
          }}
        >
          <input
            type="search"
            placeholder="Cari nama, nomor WA, atau nomor order..."
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            className="st-input"
            style={{ flex: "1 1 260px" }}
            aria-label="Cari order"
          />
          <select
            aria-label="Filter pembayaran"
            value={filterBayar}
            onChange={(e) =>
              setFilterBayar(e.target.value as typeof filterBayar)
            }
            className="st-input"
            style={{ width: "auto", minWidth: 170 }}
          >
            <option value="semua">Semua Pembayaran</option>
            <option value="belum_lunas">Belum lunas</option>
            <option value="lunas">Sudah Lunas</option>
          </select>
          <span className="st-section-hint tabular-nums">
            {tampil.length} order tampil
          </span>
        </div>

        <div className="st-chip-row" role="tablist" aria-label="Filter status">
          <button
            type="button"
            className={filter === "semua" ? "st-chip active" : "st-chip"}
            onClick={() => setFilter("semua")}
          >
            Semua ({orders.length})
          </button>
          {STATUS_ORDER.map((s) => (
            <button
              key={s}
              type="button"
              className={filter === s ? "st-chip active" : "st-chip"}
              onClick={() => setFilter(s)}
            >
              {STATUS_LABEL[s]} ({counts[s]})
            </button>
          ))}
        </div>
      </div>

      {toast && (
        <div
          className="st-feedback-ok"
          style={{
            marginBottom: 14,
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span
              className="material-symbols-outlined"
              style={{ fontSize: 18 }}
              aria-hidden="true"
            >
              check_circle
            </span>
            <span>{toast}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast("")}
            style={{
              background: "transparent",
              border: 0,
              color: "inherit",
              fontWeight: 700,
              cursor: "pointer",
              textDecoration: "underline",
            }}
          >
            Tutup
          </button>
        </div>
      )}

      {printBanner && (
        <div
          className={
            printBanner.tone === "info"
              ? "st-feedback-ok"
              : "st-feedback-err"
          }
          role={printBanner.tone === "info" ? "status" : "alert"}
          style={{
            marginBottom: 14,
            flexDirection: "column",
            alignItems: "flex-start",
            gap: 8,
          }}
        >
          <span>{printBanner.text}</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {printBanner.showPlayStore && (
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
                Pasang RawBT
              </a>
            )}
            {printBanner.showBrowserFallback && activePrintOrder && (
              <button
                type="button"
                className="st-btn-outline"
                style={{
                  minHeight: 34,
                  padding: "4px 10px",
                  fontSize: 12,
                  background: "#fff",
                }}
                onClick={() => cetakUlangOrder(activePrintOrder, true)}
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
            <button
              type="button"
              onClick={() => setPrintBanner(null)}
              style={{
                background: "transparent",
                border: 0,
                color: "inherit",
                fontWeight: 700,
                cursor: "pointer",
                textDecoration: "underline",
              }}
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="st-feedback-err" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}

      {tampil.length === 0 ? (
        <div className="st-card">
          <p className="st-section-hint" style={{ margin: 0 }}>
            Belum ada order yang cocok dengan filter saat ini.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <section className="st-table-card st-desktop-only">
            <table className="st-table">
              <thead>
                <tr>
                  <th scope="col">Kode Nota</th>
                  <th scope="col">Pelanggan</th>
                  <th scope="col">Layanan &amp; Total</th>
                  <th scope="col">Status Cucian</th>
                  <th scope="col">Pembayaran</th>
                  <th scope="col" className="st-th-right">
                    Aksi Kasir &amp; WA
                  </th>
                </tr>
              </thead>
              <tbody>
                {tampil.map((o) => {
                  const nextAct = nextStatusAction(o);
                  return (
                    <tr key={o.id}>
                      <td>
                        <Link
                          href={`/nota/${o.public_token}`}
                          className="st-td-code tabular-nums"
                        >
                          {o.order_number}
                        </Link>
                        <div className="st-section-hint">
                          {tanggalWaktu(o.created_at)}
                        </div>
                        <div className="st-section-hint">
                          Est. {tanggal(o.estimated_done)}
                        </div>
                      </td>

                      <td>
                        <div className="st-td-name">
                          {o.customers?.name ?? "-"}
                        </div>
                        <div className="st-nota-item-meta tabular-nums">
                          {o.customers?.phone ?? "-"}
                        </div>
                      </td>

                      <td style={{ maxWidth: 320 }}>
                        <div className="st-td-total tabular-nums">
                          {rupiah(Number(o.total))}
                        </div>
                        <div className="st-section-hint">
                          {(o.order_items ?? [])
                            .map(
                              (i) =>
                                `${i.service_name} (${i.qty} ${formatUnitLabel(i.unit)})`
                            )
                            .join(" · ")}
                        </div>
                        {o.notes && (
                          <div
                            className="st-section-hint"
                            style={{ fontStyle: "italic" }}
                          >
                            Catatan: {o.notes}
                          </div>
                        )}
                      </td>

                      <td>
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                            minWidth: 145,
                          }}
                        >
                          <span
                            className={`st-status-pill ${
                              o.status === "selesai"
                                ? "st-status-selesai"
                                : o.status === "diambil"
                                  ? "st-status-diambil"
                                  : ""
                            }`}
                            style={{ alignSelf: "flex-start" }}
                          >
                            {STATUS_LABEL[o.status]}
                          </span>
                          <select
                            aria-label={`Ubah status ${o.order_number}`}
                            value={o.status}
                            onChange={(e) =>
                              ubahStatus(o, e.target.value as OrderStatus)
                            }
                            className="st-input"
                            style={{ minHeight: 34, padding: "4px 10px", fontSize: 13 }}
                          >
                            {STATUS_ORDER.map((s) => (
                              <option key={s} value={s}>
                                {STATUS_LABEL[s]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>

                      <td>
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                            minWidth: 135,
                          }}
                        >
                          <span
                            className={
                              o.payment_status === "lunas"
                                ? "st-badge-tag st-badge-teal"
                                : "st-badge-tag st-badge-unpaid"
                            }
                            style={{ alignSelf: "flex-start" }}
                          >
                            {o.payment_status === "lunas"
                              ? "Lunas"
                              : "Belum lunas"}
                          </span>
                          <select
                            aria-label={`Ubah pembayaran ${o.order_number}`}
                            value={o.payment_status}
                            onChange={(e) =>
                              ubahBayar(o, e.target.value as PaymentStatus)
                            }
                            className="st-input"
                            style={{ minHeight: 34, padding: "4px 10px", fontSize: 13 }}
                          >
                            <option value="belum_lunas">Belum lunas</option>
                            <option value="lunas">Lunas</option>
                          </select>
                        </div>
                      </td>

                      <td className="st-td-right">
                        <div
                          style={{
                            display: "inline-flex",
                            flexWrap: "wrap",
                            justifyContent: "flex-end",
                            gap: 6,
                          }}
                        >
                          {nextAct && (
                            <button
                              type="button"
                              className={
                                nextAct.outline
                                  ? "st-btn-advance-outline"
                                  : "st-btn-advance"
                              }
                              onClick={() => ubahStatus(o, nextAct.target)}
                            >
                              {nextAct.label}
                            </button>
                          )}
                          <button
                            type="button"
                            className="st-btn-wa-sm"
                            disabled={sharingWaId === o.id}
                            onClick={() => handleShareWaOrder(o)}
                            title="Kirim gambar nota + caption ke WhatsApp"
                          >
                            <span
                              className="material-symbols-outlined"
                              style={{ fontSize: 15 }}
                              aria-hidden="true"
                            >
                              share
                            </span>
                            <span>
                              {sharingWaId === o.id ? "Menyiapkan..." : "WA Gambar"}
                            </span>
                          </button>
                          <a
                            className="st-btn-wa-sm"
                            href={linkWa(
                              o.customers?.phone ?? "",
                              o.status === "selesai"
                                ? pesanSelesai(o)
                                : pesanNota(o)
                            )}
                            target="_blank"
                            rel="noreferrer"
                            title={
                              o.status === "selesai"
                                ? "Kirim WA cucian selesai"
                                : "Kirim WA nota"
                            }
                          >
                            <span
                              className="material-symbols-outlined"
                              style={{ fontSize: 15 }}
                              aria-hidden="true"
                            >
                              chat
                            </span>
                            <span>
                              {o.status === "selesai"
                                ? "WA Selesai"
                                : "Kabari WA"}
                            </span>
                          </a>
                          <button
                            type="button"
                            className="st-btn-outline"
                            style={{
                              minHeight: 36,
                              padding: "4px 10px",
                              fontSize: 12,
                            }}
                            disabled={printingId === o.id}
                            onClick={() => cetakUlangOrder(o)}
                          >
                            <span
                              className="material-symbols-outlined"
                              style={{ fontSize: 15 }}
                              aria-hidden="true"
                            >
                              print
                            </span>
                            <span>
                              {printingId === o.id ? "Kirim..." : "Cetak"}
                            </span>
                          </button>
                          <Link
                            className="st-btn-outline"
                            style={{
                              minHeight: 36,
                              padding: "4px 10px",
                              fontSize: 12,
                            }}
                            href={`/nota/${o.public_token}`}
                            onClick={() => siapkanThermalCache(o)}
                          >
                            Nota
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          {/* Mobile Queue Cards */}
          <div className="st-mobile-cards">
            {tampil.map((o) => {
              const nextAct = nextStatusAction(o);
              return (
                <article
                  className="st-card"
                  key={o.id}
                  style={{
                    marginBottom: 0,
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 10,
                    }}
                  >
                    <div>
                      <div className="st-td-code tabular-nums">
                        {o.order_number}
                      </div>
                      <strong className="st-td-name">
                        {o.customers?.name ?? "-"}
                      </strong>
                      <div className="st-nota-item-meta tabular-nums">
                        {o.customers?.phone} · {tanggalWaktu(o.created_at)}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div className="st-td-total tabular-nums">
                        {rupiah(Number(o.total))}
                      </div>
                      <div
                        style={{
                          display: "flex",
                          gap: 4,
                          justifyContent: "flex-end",
                          marginTop: 4,
                          flexWrap: "wrap",
                        }}
                      >
                        <span
                          className={`st-status-pill ${
                            o.status === "selesai"
                              ? "st-status-selesai"
                              : o.status === "diambil"
                                ? "st-status-diambil"
                                : ""
                          }`}
                        >
                          {STATUS_LABEL[o.status]}
                        </span>
                        <span
                          className={
                            o.payment_status === "lunas"
                              ? "st-badge-tag st-badge-teal"
                              : "st-badge-tag st-badge-unpaid"
                          }
                        >
                          {o.payment_status === "lunas"
                            ? "Lunas"
                            : "Belum lunas"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    className="st-section-hint"
                    style={{
                      padding: "8px 10px",
                      borderRadius: 8,
                      background: "var(--st-surface)",
                    }}
                  >
                    {(o.order_items ?? [])
                      .map(
                        (i) =>
                          `${i.service_name} (${i.qty} ${formatUnitLabel(i.unit)})`
                      )
                      .join(" · ")}
                    {o.notes ? ` · Catatan: ${o.notes}` : ""}
                  </div>

                  <div className="st-grid-2 st-mobile-2col">
                    <select
                      aria-label="Ubah status cucian"
                      value={o.status}
                      onChange={(e) =>
                        ubahStatus(o, e.target.value as OrderStatus)
                      }
                      className="st-input"
                    >
                      {STATUS_ORDER.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Ubah status pembayaran"
                      value={o.payment_status}
                      onChange={(e) =>
                        ubahBayar(o, e.target.value as PaymentStatus)
                      }
                      className="st-input"
                    >
                      <option value="belum_lunas">Belum lunas</option>
                      <option value="lunas">Lunas</option>
                    </select>
                  </div>

                  {nextAct && (
                    <button
                      type="button"
                      className={
                        nextAct.outline ? "st-btn-outline" : "st-btn-primary"
                      }
                      onClick={() => ubahStatus(o, nextAct.target)}
                    >
                      {nextAct.label}
                    </button>
                  )}

                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <button
                      type="button"
                      className="st-btn-wa-sm"
                      style={{ flex: "1 1 115px", justifyContent: "center" }}
                      disabled={sharingWaId === o.id}
                      onClick={() => handleShareWaOrder(o)}
                    >
                      {sharingWaId === o.id ? "Menyiapkan..." : "WA Gambar"}
                    </button>
                    <a
                      className="st-btn-wa-sm"
                      style={{ flex: "1 1 110px", justifyContent: "center" }}
                      href={linkWa(o.customers?.phone ?? "", pesanNota(o))}
                      target="_blank"
                      rel="noreferrer"
                    >
                      WA Nota
                    </a>
                    <a
                      className="st-btn-wa-sm"
                      style={{ flex: "1 1 130px", justifyContent: "center" }}
                      href={linkWa(o.customers?.phone ?? "", pesanSelesai(o))}
                      target="_blank"
                      rel="noreferrer"
                    >
                      WA Selesai
                    </a>
                    <button
                      type="button"
                      className="st-btn-primary"
                      style={{
                        width: "auto",
                        minHeight: 36,
                        padding: "6px 12px",
                        fontSize: 12,
                        flex: "1 1 110px",
                      }}
                      disabled={printingId === o.id}
                      onClick={() => cetakUlangOrder(o)}
                    >
                      {printingId === o.id ? "Mengirim..." : "Cetak Nota"}
                    </button>
                    <Link
                      className="st-btn-outline"
                      style={{
                        minHeight: 36,
                        padding: "6px 12px",
                        fontSize: 12,
                        flex: "1 1 90px",
                      }}
                      href={`/nota/${o.public_token}`}
                      onClick={() => siapkanThermalCache(o)}
                    >
                      Buka Nota
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
      </div>

      {activePrintOrder && (
        <ThermalReceipt
          className="st-thermal-print-only"
          laundryName={identity.name}
          laundryCode={identity.code}
          laundryTagline={identity.tagline}
          laundryAddress={identity.address}
          laundryPhone={identity.phone}
          laundryContact={identity.contact_info}
          laundryLogoUrl={identity.logo_url}
          createdAt={activePrintOrder.created_at}
          orderNumber={activePrintOrder.order_number}
          customerName={activePrintOrder.customers?.name ?? "Pelanggan Umum"}
          customerPhone={activePrintOrder.customers?.phone ?? ""}
          items={(activePrintOrder.order_items ?? []).map((i) => ({
            service_name: i.service_name,
            unit: i.unit,
            qty: Number(i.qty),
            price: Number(i.price),
            subtotal: Number(i.subtotal),
          }))}
          total={Number(activePrintOrder.total)}
          paidAmount={resolveOrderPaidAmount(activePrintOrder)}
          paymentStatus={activePrintOrder.payment_status}
          cashierName={
            loadThermalMeta(activePrintOrder.public_token)?.cashierName ||
            auth.profile?.name ||
            "Kasir"
          }
          notes={activePrintOrder.notes}
        />
      )}
      {waImageOrder && (
        <WaNotaImageModal
          open={Boolean(waImageOrder)}
          onClose={() => {
            setWaImageOrder(null);
            setWaModalInitImage(null);
            setWaModalInitNotice(null);
          }}
          payload={buildOrderImagePayload(waImageOrder)}
          initialImage={waModalInitImage}
          initialNotice={waModalInitNotice}
          legacyWaText={pesanNota(waImageOrder)}
        />
      )}
    </Shell>
  );
}
