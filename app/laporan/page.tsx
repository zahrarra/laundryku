"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import { useAuth } from "@/lib/useAuth";
import { supabase } from "@/lib/supabase";
import {
  hariIni,
  rupiah,
  tambahHari,
  tanggal,
  tanggalWaktu,
} from "@/lib/format";
import { STATUS_LABEL, STATUS_ORDER, type Order } from "@/lib/types";

function formatSingkatRp(nilai: number): string {
  if (nilai >= 1_000_000) return `${(nilai / 1_000_000).toFixed(1)}jt`;
  if (nilai >= 1_000) return `${Math.round(nilai / 1_000)}rb`;
  return String(Math.round(nilai));
}

function labelTanggalSingkat(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  if (Number.isNaN(d.getTime())) return iso.slice(5);
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
  }).format(d);
}

export default function Laporan() {
  const auth = useAuth();
  const [tanggalDipilih, setTanggalDipilih] = useState(hariIni());
  const [weekOrders, setWeekOrders] = useState<Order[]>([]);

  const start7Days = tambahHari(tanggalDipilih, -6);

  useEffect(() => {
    if (!supabase || !auth.profile) return;
    supabase
      .from("orders")
      .select("*, customers(name, phone), order_items(*)")
      .eq("laundry_id", auth.profile.laundry_id)
      .gte("created_at", start7Days + "T00:00:00")
      .lt("created_at", tambahHari(tanggalDipilih, 1) + "T00:00:00")
      .order("created_at", { ascending: true })
      .then(({ data }) => setWeekOrders((data as Order[]) ?? []));
  }, [auth.profile, start7Days, tanggalDipilih]);

  const orders = useMemo(
    () =>
      weekOrders.filter((o) => o.created_at.slice(0, 10) === tanggalDipilih),
    [weekOrders, tanggalDipilih]
  );

  const omzet = orders.reduce((s, o) => s + Number(o.total), 0);
  const lunas = orders.filter((o) => o.payment_status === "lunas");
  const belum = orders.filter((o) => o.payment_status === "belum_lunas");
  const totalLunas = lunas.reduce((s, o) => s + Number(o.total), 0);
  const totalBelum = belum.reduce((s, o) => s + Number(o.total), 0);
  const totalKg =
    Math.round(
      orders.reduce(
        (s, o) =>
          s +
          (o.order_items ?? [])
            .filter((i) => i.unit === "kg")
            .reduce((a, i) => a + Number(i.qty), 0),
        0
      ) * 10
    ) / 10;
  const siapAmbil = orders.filter((o) => o.status === "selesai").length;

  const chartDays = useMemo(() => {
    const arr: { date: string; label: string; total: number; count: number }[] =
      [];
    for (let i = 0; i < 7; i++) {
      const d = tambahHari(start7Days, i);
      const list = weekOrders.filter((o) => o.created_at.slice(0, 10) === d);
      arr.push({
        date: d,
        label: labelTanggalSingkat(d),
        total: list.reduce((s, o) => s + Number(o.total), 0),
        count: list.length,
      });
    }
    const maxTotal = Math.max(1, ...arr.map((x) => x.total));
    return { arr, maxTotal };
  }, [weekOrders, start7Days]);

  const persenLunas = omzet > 0 ? Math.round((totalLunas / omzet) * 100) : 0;

  return (
    <Shell auth={auth}>
      {/* Header matching Stitch Laporan Harian */}
      <div className="st-page-head">
        <div>
          <span className="st-eyebrow-pill">REKAP HARIAN KASIR</span>
          <h1 className="st-display-title">
            Laporan <span>Harian Kasir</span>
          </h1>
          <p className="st-page-subtitle">
            Ringkasan omzet, grafik pendapatan, dan daftar transaksi —{" "}
            {tanggal(tanggalDipilih)}.
          </p>
        </div>

        <div
          className="no-print"
          style={{
            display: "flex",
            gap: 8,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <input
            id="tgl"
            type="date"
            aria-label="Pilih tanggal laporan"
            value={tanggalDipilih}
            onChange={(e) => setTanggalDipilih(e.target.value)}
            className="st-input"
            style={{ width: "auto", minWidth: 165 }}
          />
          <button
            type="button"
            className="st-btn-outline"
            onClick={() => setTanggalDipilih(hariIni())}
          >
            Hari Ini
          </button>
          <button
            type="button"
            className="st-btn-primary"
            style={{ width: "auto" }}
            onClick={() => window.print()}
          >
            <span
              className="material-symbols-outlined"
              style={{ fontSize: 18 }}
              aria-hidden="true"
            >
              print
            </span>
            <span>Cetak Rekap</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <section className="st-grid-4" style={{ marginBottom: 18 }}>
        <article className="st-stat-card-rich">
          <div>
            <span className="st-kpi-label">TOTAL OMZET</span>
            <div
              className="st-kpi-value tabular-nums"
              style={{ color: "var(--st-primary)", marginTop: 4 }}
            >
              {rupiah(omzet)}
            </div>
            <span className="st-kpi-sub tabular-nums">
              Lunas: {rupiah(totalLunas)}
            </span>
          </div>
          <div className="st-stat-icon-box st-stat-icon-blue">
            <span className="material-symbols-outlined" aria-hidden="true">
              payments
            </span>
          </div>
        </article>

        <article className="st-stat-card-rich">
          <div>
            <span className="st-kpi-label">ORDER MASUK</span>
            <div className="st-kpi-value tabular-nums" style={{ marginTop: 4 }}>
              {orders.length} Order
            </div>
            <span className="st-kpi-sub tabular-nums">
              Total berat: {totalKg} kg
            </span>
          </div>
          <div className="st-stat-icon-box st-stat-icon-navy">
            <span className="material-symbols-outlined" aria-hidden="true">
              receipt_long
            </span>
          </div>
        </article>

        <article className="st-stat-card-rich">
          <div>
            <span className="st-kpi-label">SIAP DIAMBIL</span>
            <div
              className="st-kpi-value tabular-nums"
              style={{ color: "var(--st-secondary)", marginTop: 4 }}
            >
              {siapAmbil} Cucian
            </div>
            <span className="st-kpi-sub">Order tanggal ini berstatus selesai</span>
          </div>
          <div className="st-stat-icon-box st-stat-icon-teal">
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
              {rupiah(totalBelum)}
            </div>
            <span className="st-kpi-sub tabular-nums">
              {belum.length} order belum dibayar
            </span>
          </div>
          <div className="st-stat-icon-box st-stat-icon-warn">
            <span className="material-symbols-outlined" aria-hidden="true">
              pending_actions
            </span>
          </div>
        </article>
      </section>

      {/* Grafik & Ringkasan Pembayaran/Status */}
      <div className="st-grid-2" style={{ marginBottom: 18, alignItems: "stretch" }}>
        <section className="st-card" style={{ marginBottom: 0 }}>
          <div className="st-section-head" style={{ marginBottom: 6 }}>
            <div>
              <h2 className="st-section-h2">
                Grafik Omzet <span>7 Hari</span>
              </h2>
              <span className="st-section-hint">
                Rentang {labelTanggalSingkat(start7Days)} –{" "}
                {labelTanggalSingkat(tanggalDipilih)}
              </span>
            </div>
            <span className="st-badge-tag tabular-nums">
              {weekOrders.length} order / 7 hari
            </span>
          </div>

          <div
            className="st-bar-chart"
            role="img"
            aria-label="Grafik omzet 7 hari"
          >
            {chartDays.arr.map((d) => {
              const pct = Math.max(
                d.total > 0 ? 12 : 4,
                Math.round((d.total / chartDays.maxTotal) * 100)
              );
              const isSelected = d.date === tanggalDipilih;
              return (
                <div className="st-bar-col" key={d.date}>
                  <span className="st-bar-val tabular-nums">
                    {d.total > 0 ? formatSingkatRp(d.total) : "0"}
                  </span>
                  <div
                    className="st-bar-track"
                    title={`${tanggal(d.date)}: ${rupiah(d.total)} (${d.count} order)`}
                  >
                    <div
                      className={
                        isSelected ? "st-bar-fill active" : "st-bar-fill"
                      }
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span
                    className={
                      isSelected ? "st-bar-label active" : "st-bar-label"
                    }
                  >
                    {d.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section
          className="st-card"
          style={{
            marginBottom: 0,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 14,
          }}
        >
          <div>
            <div className="st-section-head" style={{ marginBottom: 10 }}>
              <h2 className="st-section-h2">
                Rasio <span>Pembayaran &amp; Status</span>
              </h2>
              <span className="st-badge-tag st-badge-teal tabular-nums">
                {persenLunas}% Lunas
              </span>
            </div>

            <div className="st-seg-bar" style={{ marginBottom: 10 }}>
              <div
                className="st-seg-fill"
                style={{
                  width: `${persenLunas}%`,
                  background: "var(--st-secondary)",
                }}
              />
              <div
                className="st-seg-fill"
                style={{
                  width: `${100 - persenLunas}%`,
                  background: "#f59e0b",
                }}
              />
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 13,
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <span className="tabular-nums">
                Lunas ({lunas.length}): <strong>{rupiah(totalLunas)}</strong>
              </span>
              <span className="tabular-nums">
                Belum ({belum.length}): <strong>{rupiah(totalBelum)}</strong>
              </span>
            </div>
          </div>

          <div
            style={{
              borderTop: "1px solid var(--st-surface-dim)",
              paddingTop: 12,
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: 8,
            }}
          >
            {STATUS_ORDER.map((st) => {
              const cnt = orders.filter((o) => o.status === st).length;
              return (
                <div
                  key={st}
                  style={{
                    padding: "8px 10px",
                    borderRadius: 10,
                    background: "var(--st-surface)",
                    border: "1px solid var(--st-outline-variant)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span className="st-section-hint">{STATUS_LABEL[st]}</span>
                  <strong className="tabular-nums">{cnt}</strong>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Transaction Table / Mobile Cards */}
      <div className="st-card" style={{ padding: 0, overflow: "hidden" }}>
        <div
          style={{
            padding: "16px 18px 12px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
          }}
        >
          <h2 className="st-section-h2">Rincian Transaksi Harian</h2>
          <span className="st-section-hint tabular-nums">
            {orders.length} transaksi
          </span>
        </div>

        {orders.length === 0 ? (
          <p
            className="st-section-hint"
            style={{ padding: "0 18px 18px", margin: 0 }}
          >
            Tidak ada order pada tanggal ini.
          </p>
        ) : (
          <>
            <div
              className="st-table-card st-desktop-only"
              style={{ border: 0, boxShadow: "none", borderRadius: 0 }}
            >
              <table className="st-table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Kode Nota</th>
                    <th>Pelanggan</th>
                    <th>Status</th>
                    <th>Pembayaran</th>
                    <th className="st-th-right">Nominal</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <span className="st-nota-item-meta tabular-nums">
                          {tanggalWaktu(o.created_at)}
                        </span>
                      </td>
                      <td>
                        <Link
                          href={`/nota/${o.public_token}`}
                          className="st-td-code tabular-nums"
                        >
                          {o.order_number}
                        </Link>
                      </td>
                      <td>
                        <span className="st-td-name">
                          {o.customers?.name ?? "-"}
                        </span>
                      </td>
                      <td>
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
                      </td>
                      <td>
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
                      </td>
                      <td className="st-td-right">
                        <span className="st-td-total tabular-nums">
                          {rupiah(Number(o.total))}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="st-mobile-cards" style={{ padding: "0 14px 16px" }}>
              {orders.map((o) => (
                <div
                  key={o.id}
                  style={{
                    border: "1px solid var(--st-outline-variant)",
                    borderRadius: 12,
                    padding: 12,
                    background: "var(--st-surface)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <div>
                      <Link
                        href={`/nota/${o.public_token}`}
                        className="st-td-code tabular-nums"
                      >
                        {o.order_number}
                      </Link>
                      <div className="st-td-name">
                        {o.customers?.name ?? "-"}
                      </div>
                      <div className="st-section-hint">
                        {tanggalWaktu(o.created_at)}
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
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}
