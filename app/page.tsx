"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import LaundryLogo from "@/components/LaundryLogo";
import { useAuth } from "@/lib/useAuth";
import { supabase } from "@/lib/supabase";
import { hariIni, linkWa, rupiah, tambahHari, tanggal, tanggalWaktu } from "@/lib/format";
import { STATUS_LABEL, STATUS_ORDER, type Order } from "@/lib/types";
import { resolveLaundryIdentity } from "@/lib/config";

function formatSingkatRp(nilai: number): string {
  if (nilai >= 1_000_000) return `${(nilai / 1_000_000).toFixed(1)}jt`;
  if (nilai >= 1_000) return `${Math.round(nilai / 1_000)}rb`;
  return String(Math.round(nilai));
}

function labelHariPendek(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  if (Number.isNaN(d.getTime())) return iso.slice(5);
  return new Intl.DateTimeFormat("id-ID", { weekday: "short" }).format(d);
}

export default function Beranda() {
  const auth = useAuth();
  const identity = resolveLaundryIdentity(auth.laundry);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const today = hariIni();
  const sevenDaysAgo = tambahHari(today, -6);

  useEffect(() => {
    if (!supabase || !auth.profile) return;
    supabase
      .from("orders")
      .select("*, customers(name, phone), order_items(*)")
      .eq("laundry_id", auth.profile.laundry_id)
      .order("created_at", { ascending: false })
      .limit(120)
      .then(({ data }) => setRecentOrders((data as Order[]) ?? []));
  }, [auth.profile]);

  const ordersHariIni = useMemo(
    () => recentOrders.filter((o) => o.created_at.slice(0, 10) === today),
    [recentOrders, today]
  );

  const omzetHariIni = ordersHariIni.reduce((s, o) => s + Number(o.total), 0);
  const lunasHariIni = ordersHariIni
    .filter((o) => o.payment_status === "lunas")
    .reduce((s, o) => s + Number(o.total), 0);
  const belumLunasHariIni = ordersHariIni.filter(
    (o) => o.payment_status === "belum_lunas"
  );
  const totalBelumHariIni = belumLunasHariIni.reduce(
    (s, o) => s + Number(o.total),
    0
  );
  const totalKgHariIni =
    Math.round(
      ordersHariIni.reduce(
        (s, o) =>
          s +
          (o.order_items ?? [])
            .filter((i) => i.unit === "kg")
            .reduce((a, i) => a + Number(i.qty), 0),
        0
      ) * 10
    ) / 10;

  const aktifSemua = recentOrders.filter((o) => o.status !== "diambil");
  const siapDiambil = recentOrders.filter((o) => o.status === "selesai");

  // Data grafik 7 hari terakhir
  const grafik7Hari = useMemo(() => {
    const days: { date: string; label: string; total: number; count: number }[] =
      [];
    for (let i = 0; i < 7; i++) {
      const date = tambahHari(sevenDaysAgo, i);
      const dayOrders = recentOrders.filter(
        (o) => o.created_at.slice(0, 10) === date
      );
      days.push({
        date,
        label: labelHariPendek(date),
        total: dayOrders.reduce((s, o) => s + Number(o.total), 0),
        count: dayOrders.length,
      });
    }
    const maxTotal = Math.max(1, ...days.map((d) => d.total));
    return { days, maxTotal };
  }, [recentOrders, sevenDaysAgo]);

  // Komposisi status dari antrean aktif + transaksi terbaru
  const statusCounts = useMemo(() => {
    const counts = {
      diterima: 0,
      proses: 0,
      selesai: 0,
      diambil: 0,
    };
    recentOrders.forEach((o) => {
      if (o.status in counts) counts[o.status] += 1;
    });
    return counts;
  }, [recentOrders]);

  const totalRecent = Math.max(1, recentOrders.length);

  return (
    <Shell auth={auth}>
      {/* Hero Banner */}
      <section className="st-dashboard-hero">
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <LaundryLogo
            src={identity.logo_url}
            alt={`Logo ${identity.name}`}
            size={56}
          />
          <div>
            <span className="st-eyebrow-pill">DASHBOARD KASIR HARIAN</span>
            <h1 className="st-dashboard-hero-title">
              Halo, <span>{auth.profile?.name}</span> — {identity.name}
            </h1>
            <p className="st-dashboard-hero-sub">
              Pantau omzet hari ini, progres antrean cucian, dan aktivitas
              transaksi terbaru pada {tanggal(today)}.
            </p>
          </div>
        </div>

        <div className="st-hero-actions">
          <Link href="/order/baru" className="st-btn-cta-light">
            <span
              className="material-symbols-outlined"
              style={{ fontSize: 19 }}
              aria-hidden="true"
            >
              add_circle
            </span>
            <span>Input Order Baru</span>
          </Link>
          <Link href="/katalog" className="st-btn-glass">
            <span
              className="material-symbols-outlined"
              style={{ fontSize: 19 }}
              aria-hidden="true"
            >
              category
            </span>
            <span>Katalog Layanan</span>
          </Link>
        </div>
      </section>

      {/* 4 KPI Cards */}
      <section className="st-grid-4" style={{ marginBottom: 18 }}>
        <article className="st-stat-card-rich">
          <div>
            <span className="st-kpi-label">OMZET HARI INI</span>
            <div
              className="st-kpi-value tabular-nums"
              style={{ color: "var(--st-primary)", marginTop: 4 }}
            >
              {rupiah(omzetHariIni)}
            </div>
            <span className="st-kpi-sub tabular-nums">
              Sudah lunas: {rupiah(lunasHariIni)}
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
            <span className="st-kpi-label">ORDER MASUK HARI INI</span>
            <div className="st-kpi-value tabular-nums" style={{ marginTop: 4 }}>
              {ordersHariIni.length} Order
            </div>
            <span className="st-kpi-sub tabular-nums">
              Total berat: {totalKgHariIni} kg
            </span>
          </div>
          <div className="st-stat-icon-box st-stat-icon-teal">
            <span className="material-symbols-outlined" aria-hidden="true">
              shopping_bag
            </span>
          </div>
        </article>

        <article className="st-stat-card-rich">
          <div>
            <span className="st-kpi-label">CUCIAN AKTIF</span>
            <div className="st-kpi-value tabular-nums" style={{ marginTop: 4 }}>
              {aktifSemua.length} Cucian
            </div>
            <span className="st-kpi-sub tabular-nums">
              {siapDiambil.length} siap diambil · Siap WA
            </span>
          </div>
          <div className="st-stat-icon-box st-stat-icon-navy">
            <span className="material-symbols-outlined" aria-hidden="true">
              local_laundry_service
            </span>
          </div>
        </article>

        <article className="st-stat-card-rich">
          <div>
            <span className="st-kpi-label">BELUM LUNAS HARI INI</span>
            <div
              className="st-kpi-value tabular-nums"
              style={{ color: "#93000a", marginTop: 4 }}
            >
              {rupiah(totalBelumHariIni)}
            </div>
            <span className="st-kpi-sub tabular-nums">
              {belumLunasHariIni.length} order menunggu pelunasan
            </span>
          </div>
          <div className="st-stat-icon-box st-stat-icon-warn">
            <span className="material-symbols-outlined" aria-hidden="true">
              account_balance_wallet
            </span>
          </div>
        </article>
      </section>

      {/* Main Split: Charts & Recent Activity vs Status & Quick Links */}
      <div className="st-dash-split">
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* 7-Day Revenue Chart */}
          <section className="st-card" style={{ marginBottom: 0 }}>
            <div className="st-section-head" style={{ marginBottom: 6 }}>
              <div>
                <h2 className="st-section-h2">
                  Tren Pendapatan <span>7 Hari Terakhir</span>
                </h2>
                <span className="st-section-hint">
                  Perbandingan omzet harian hingga {tanggal(today)}
                </span>
              </div>
              <Link href="/laporan" className="st-btn-outline" style={{ minHeight: 36, padding: "6px 12px", fontSize: 13 }}>
                Buka Laporan →
              </Link>
            </div>

            <div className="st-bar-chart" role="img" aria-label="Grafik pendapatan 7 hari terakhir">
              {grafik7Hari.days.map((d) => {
                const pct = Math.max(
                  d.total > 0 ? 12 : 4,
                  Math.round((d.total / grafik7Hari.maxTotal) * 100)
                );
                const isToday = d.date === today;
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
                          isToday ? "st-bar-fill active" : "st-bar-fill"
                        }
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <span
                      className={
                        isToday ? "st-bar-label active" : "st-bar-label"
                      }
                    >
                      {isToday ? "Hari Ini" : d.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Recent Activity */}
          <section className="st-card" style={{ marginBottom: 0 }}>
            <div className="st-section-head" style={{ marginBottom: 12 }}>
              <div>
                <h2 className="st-section-h2">
                  Aktivitas <span>Order Terbaru</span>
                </h2>
                <span className="st-section-hint">
                  Transaksi paling baru dari meja kasir
                </span>
              </div>
              <Link href="/order" className="st-section-hint">
                Lihat semua status →
              </Link>
            </div>

            {recentOrders.length === 0 ? (
              <p className="st-section-hint" style={{ margin: 0 }}>
                Belum ada order tercatat. Mulai dengan menekan tombol Input Order
                Baru.
              </p>
            ) : (
              <div className="st-extra-list">
                {recentOrders.slice(0, 6).map((o) => (
                  <div className="st-extra-row" key={o.id}>
                    <div style={{ minWidth: 170 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <strong className="st-nota-item-name">
                          {o.customers?.name ?? "-"}
                        </strong>
                        <span className="st-td-code tabular-nums">
                          {o.order_number}
                        </span>
                      </div>
                      <div className="st-nota-item-meta tabular-nums">
                        {tanggalWaktu(o.created_at)} ·{" "}
                        <strong style={{ color: "var(--st-on-surface)" }}>
                          {rupiah(Number(o.total))}
                        </strong>
                      </div>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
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
                      <a
                        className="st-btn-wa-sm"
                        href={linkWa(
                          o.customers?.phone ?? "",
                          `Halo ${o.customers?.name ?? ""}, status cucian Anda (${o.order_number}): ${STATUS_LABEL[o.status]}.`
                        )}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <span
                          className="material-symbols-outlined"
                          style={{ fontSize: 15 }}
                          aria-hidden="true"
                        >
                          chat
                        </span>
                        <span>WA</span>
                      </a>
                      <Link
                        href={`/nota/${o.public_token}`}
                        className="st-btn-outline"
                        style={{
                          minHeight: 36,
                          padding: "4px 10px",
                          fontSize: 12,
                        }}
                      >
                        Nota
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Status Breakdown + Quick Menu */}
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <section className="st-card" style={{ marginBottom: 0 }}>
            <div className="st-section-head" style={{ marginBottom: 12 }}>
              <div>
                <h2 className="st-section-h2">
                  Distribusi <span>Status Cucian</span>
                </h2>
                <span className="st-section-hint">
                  Dari {recentOrders.length} order terbaru
                </span>
              </div>
            </div>

            <div className="st-seg-bar" style={{ marginBottom: 14 }}>
              <div
                className="st-seg-fill"
                style={{
                  width: `${(statusCounts.diterima / totalRecent) * 100}%`,
                  background: "#64748b",
                }}
              />
              <div
                className="st-seg-fill"
                style={{
                  width: `${(statusCounts.proses / totalRecent) * 100}%`,
                  background: "var(--st-primary)",
                }}
              />
              <div
                className="st-seg-fill"
                style={{
                  width: `${(statusCounts.selesai / totalRecent) * 100}%`,
                  background: "var(--st-secondary)",
                }}
              />
              <div
                className="st-seg-fill"
                style={{
                  width: `${(statusCounts.diambil / totalRecent) * 100}%`,
                  background: "#cbd5e1",
                }}
              />
            </div>

            <div className="st-extra-list">
              {STATUS_ORDER.map((st) => {
                const count = statusCounts[st];
                const pct = Math.round((count / totalRecent) * 100);
                return (
                  <div className="st-extra-row" key={st}>
                    <div
                      style={{ display: "flex", alignItems: "center", gap: 8 }}
                    >
                      <span
                        className={`st-status-pill ${
                          st === "selesai"
                            ? "st-status-selesai"
                            : st === "diambil"
                              ? "st-status-diambil"
                              : ""
                        }`}
                      >
                        {STATUS_LABEL[st]}
                      </span>
                    </div>
                    <span className="st-nota-item-sub tabular-nums">
                      {count} order ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="st-card" style={{ marginBottom: 0 }}>
            <h2 className="st-section-h2" style={{ marginBottom: 12 }}>
              Akses Cepat <span>Operasional</span>
            </h2>
            <div className="st-quick-tiles">
              <Link href="/order/baru" className="st-quick-tile">
                <div className="st-quick-tile-icon">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    point_of_sale
                  </span>
                </div>
                <div>
                  <strong style={{ display: "block", fontSize: 14 }}>
                    Input Order
                  </strong>
                  <span className="st-section-hint">Hitung otomatis</span>
                </div>
              </Link>

              <Link href="/katalog" className="st-quick-tile">
                <div className="st-quick-tile-icon">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    category
                  </span>
                </div>
                <div>
                  <strong style={{ display: "block", fontSize: 14 }}>
                    Katalog Layanan
                  </strong>
                  <span className="st-section-hint">Kiloan &amp; satuan</span>
                </div>
              </Link>

              <Link href="/order" className="st-quick-tile">
                <div className="st-quick-tile-icon">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    local_laundry_service
                  </span>
                </div>
                <div>
                  <strong style={{ display: "block", fontSize: 14 }}>
                    Status Cucian
                  </strong>
                  <span className="st-section-hint">Update &amp; WA</span>
                </div>
              </Link>

              <Link href="/pengaturan" className="st-quick-tile">
                <div className="st-quick-tile-icon">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    tune
                  </span>
                </div>
                <div>
                  <strong style={{ display: "block", fontSize: 14 }}>
                    Atur Tarif
                  </strong>
                  <span className="st-section-hint">Durasi &amp; min kg</span>
                </div>
              </Link>
            </div>
          </section>
        </div>
      </div>
    </Shell>
  );
}
