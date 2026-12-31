"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Shell from "@/components/Shell";
import BeratInput from "@/components/BeratInput";
import { useAuth } from "@/lib/useAuth";
import { supabase } from "@/lib/supabase";
import { rupiah } from "@/lib/format";
import type { Service, ServiceCategory } from "@/lib/types";
import {
  formatUnitLabel,
  hitungTagihanItem,
  kategoriKiloanDari,
  labelKategori,
  loadOrderDraft,
  metaKategori,
  normalizeService,
  saveOrderDraft,
  type DraftOrderItem,
  type NormalizedService,
} from "@/lib/pricing";

export default function KatalogLayanan() {
  const auth = useAuth();
  const router = useRouter();
  const [services, setServices] = useState<NormalizedService[]>([]);
  const [kategori, setKategori] = useState<"semua" | ServiceCategory>("semua");
  const [cari, setCari] = useState("");
  const [draft, setDraft] = useState<Record<string, DraftOrderItem>>({});
  const [notif, setNotif] = useState("");

  useEffect(() => {
    setDraft(loadOrderDraft());
  }, []);

  useEffect(() => {
    if (!supabase || !auth.profile) return;
    supabase
      .from("services")
      .select("*")
      .eq("laundry_id", auth.profile.laundry_id)
      .eq("is_active", true)
      .order("sort_order")
      .then(({ data }) => {
        const list = ((data as Service[]) ?? []).map(normalizeService);
        setServices(list);
      });
  }, [auth.profile]);

  const kategoriCounts = useMemo(() => {
    const map: Record<string, number> = {};
    services.forEach((s) => {
      map[s.category] = (map[s.category] ?? 0) + 1;
    });
    return map;
  }, [services]);

  const kategoriTersedia = useMemo(
    () => kategoriKiloanDari(services),
    [services]
  );

  const tampil = useMemo(() => {
    return services.filter((s) => {
      if (kategori !== "semua" && s.category !== kategori) return false;
      if (!cari.trim()) return true;
      const q = cari.toLowerCase();
      const catLabel = labelKategori(s.category).toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.duration_label.toLowerCase().includes(q) ||
        s.unit.toLowerCase().includes(q) ||
        catLabel.includes(q)
      );
    });
  }, [services, kategori, cari]);

  const draftItems = Object.values(draft).filter((d) => d.qty > 0);
  const jumlahDraft = draftItems.length;
  const estimasiTotalDraft = useMemo(() => {
    return services.reduce((sum, s) => {
      const d = draft[s.id];
      if (!d || d.qty <= 0) return sum;
      const unitPrice = d.customPrice !== undefined ? d.customPrice : s.price;
      return sum + hitungTagihanItem(d.qty, unitPrice, s.min_qty).subtotal;
    }, 0);
  }, [services, draft]);

  function setItemDraft(
    svc: NormalizedService,
    nextQty: number,
    nextCustomPrice?: number
  ) {
    const cleanQty = Math.max(0, Math.round(nextQty * 100) / 100);
    setDraft((prev) => {
      const next = { ...prev };
      if (cleanQty <= 0) {
        delete next[svc.id];
      } else {
        next[svc.id] = {
          serviceId: svc.id,
          qty: cleanQty,
          customPrice:
            nextCustomPrice !== undefined
              ? nextCustomPrice
              : prev[svc.id]?.customPrice,
        };
      }
      saveOrderDraft(next);
      return next;
    });
  }

  function tambahSatu(svc: NormalizedService) {
    const cur = draft[svc.id]?.qty ?? 0;
    const step = svc.unit === "kg" ? 0.1 : 1;
    const nextQty = cur === 0 && svc.min_qty > 1 ? svc.min_qty : cur + step;
    setItemDraft(svc, nextQty);
    setNotif(`${svc.name} ditambahkan ke draf order.`);
  }

  return (
    <Shell auth={auth}>
      <div className="st-page-head">
        <div>
          <span className="st-eyebrow-pill">KATALOG LAYANAN &amp; TARIF</span>
          <h1 className="st-display-title">
            Katalog <span>Layanan Laundry</span>
          </h1>
          <p className="st-page-subtitle">
            Tarif kiloan: Cuci Komplit, Cuci Lipat, Setrika.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link href="/pengaturan" className="st-btn-outline">
            <span
              className="material-symbols-outlined"
              style={{ fontSize: 18 }}
              aria-hidden="true"
            >
              tune
            </span>
            <span>Kelola Harga</span>
          </Link>
          <button
            type="button"
            className="st-btn-primary"
            style={{ width: "auto" }}
            onClick={() => router.push("/order/baru")}
          >
            <span
              className="material-symbols-outlined"
              style={{ fontSize: 18 }}
              aria-hidden="true"
            >
              shopping_cart_checkout
            </span>
            <span>
              Ke Input Order{jumlahDraft > 0 ? ` (${jumlahDraft})` : ""}
            </span>
          </button>
        </div>
      </div>

      {/* Showcase 3 Kategori Kiloan Utama */}
      <section className="st-cat-summary-grid" aria-label="Kategori kiloan utama">
        {kategoriTersedia.map((meta) => {
          const catId = meta.id;
          const catServices = services.filter((s) => s.category === catId);
          const minPrice = catServices.length
            ? Math.min(...catServices.map((s) => s.price))
            : 0;
          const isSelected = kategori === catId;
          return (
            <button
              key={catId}
              type="button"
              className={
                isSelected ? "st-cat-banner active" : "st-cat-banner"
              }
              onClick={() =>
                setKategori((prev) => (prev === catId ? "semua" : catId))
              }
            >
              <img
                src={meta.photo}
                alt={meta.label}
                className="st-cat-thumb"
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <strong className="st-service-title">{meta.label}</strong>
                  <span className="st-badge-tag tabular-nums">
                    {catServices.length} paket
                  </span>
                </div>
                <p
                  className="st-section-hint"
                  style={{ margin: "2px 0 4px", lineHeight: "16px" }}
                >
                  {meta.description}
                </p>
                <span className="st-service-price tabular-nums">
                  {minPrice > 0
                    ? `Mulai ${rupiah(minPrice)} / kg`
                    : "Belum diatur"}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {notif && (
        <div className="st-feedback-ok" style={{ marginBottom: 14 }}>
          <span
            className="material-symbols-outlined"
            style={{ fontSize: 18 }}
            aria-hidden="true"
          >
            check_circle
          </span>
          <span>{notif}</span>
        </div>
      )}

      {/* Search & Category Chips */}
      <div
        className="st-card"
        style={{ display: "flex", flexDirection: "column", gap: 14 }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ flex: "1 1 280px" }}>
            <input
              type="search"
              placeholder="Cari layanan (mis. Sepatu, Karpet, Kilat, Cuci Lipat...)"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              className="st-input"
              aria-label="Cari layanan"
            />
          </div>
          <span className="st-section-hint tabular-nums">
            Menampilkan {tampil.length} dari {services.length} layanan aktif
          </span>
        </div>

        <div className="st-chip-row" role="tablist" aria-label="Filter kategori">
          <button
            type="button"
            role="tab"
            aria-selected={kategori === "semua"}
            className={kategori === "semua" ? "st-chip active" : "st-chip"}
            onClick={() => setKategori("semua")}
          >
            Semua ({services.length})
          </button>
          {kategoriTersedia.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={kategori === cat.id}
              className={kategori === cat.id ? "st-chip active" : "st-chip"}
              onClick={() => setKategori(cat.id)}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 16 }}
                aria-hidden="true"
              >
                {cat.icon}
              </span>
              <span>
                {cat.label} ({kategoriCounts[cat.id] ?? 0})
              </span>
            </button>
          ))}
        </div>
      </div>

      {tampil.length === 0 ? (
        <div className="st-card">
          <p className="st-section-hint" style={{ margin: 0 }}>
            Belum ada layanan di kategori ini. Anda dapat menambahkannya melalui
            halaman <Link href="/pengaturan">Pengaturan</Link>.
          </p>
        </div>
      ) : (
        <div className="st-grid-3">
          {tampil.map((svc) => {
            const cat = metaKategori(svc.category);
            const current = draft[svc.id];
            const activeQty = current?.qty ?? 0;
            const unitPrice =
              current?.customPrice !== undefined
                ? current.customPrice
                : svc.price;
            const calc = hitungTagihanItem(activeQty, unitPrice, svc.min_qty);
            const step = svc.unit === "kg" ? 0.1 : 1;
            const unitLabel = formatUnitLabel(svc.unit);
            const isNonKiloan = svc.unit !== "kg";

            return (
              <article
                key={svc.id}
                className={
                  activeQty > 0
                    ? "st-service-card has-qty"
                    : "st-service-card"
                }
              >
                <div className="st-service-body">
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <span className="st-badge-tag">
                      <span
                        className="material-symbols-outlined"
                        style={{ fontSize: 14 }}
                        aria-hidden="true"
                      >
                        {cat.icon}
                      </span>
                      <span>{cat.label}</span>
                    </span>
                    <span className="st-badge-tag st-badge-teal">
                      {svc.duration_label}
                    </span>
                  </div>

                  <h2 className="st-service-title" style={{ marginTop: 4 }}>
                    {svc.name}
                  </h2>

                  <div className="st-service-price-row">
                    <span className="st-service-price tabular-nums">
                      {rupiah(svc.price)} / {unitLabel}
                    </span>
                    {svc.min_qty > 0 && (
                      <span
                        className={
                          svc.min_qty > 1
                            ? "st-badge-tag st-badge-warn"
                            : "st-badge-tag"
                        }
                      >
                        Min. {svc.min_qty} {unitLabel}
                      </span>
                    )}
                  </div>

                  {isNonKiloan && activeQty > 0 && (
                    <label className="st-field" style={{ marginTop: 4 }}>
                      <span className="st-field-label">
                        Harga per {unitLabel} (fleksibel)
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={unitPrice}
                        onChange={(e) =>
                          setItemDraft(
                            svc,
                            activeQty,
                            Math.max(0, Number(e.target.value) || 0)
                          )
                        }
                        className="st-input st-input-mono"
                        style={{ minHeight: 38 }}
                      />
                    </label>
                  )}
                </div>

                <div className="st-service-controls">
                  {activeQty > 0 ? (
                    <>
                      <div className="st-qty-stepper-row">
                        <button
                          type="button"
                          onClick={() => setItemDraft(svc, activeQty - step)}
                          aria-label={`Kurangi ${svc.name}`}
                          className="st-qty-btn-minus"
                        >
                          <span
                            className="material-symbols-outlined"
                            aria-hidden="true"
                          >
                            remove
                          </span>
                        </button>
                        <div className="st-qty-input-wrap">
                          {svc.unit === "kg" ? (
                            <BeratInput
                              value={activeQty}
                              onChangeQty={(qty) => setItemDraft(svc, qty)}
                              ariaLabel={`Berat ${svc.name}`}
                              className="st-qty-input tabular-nums"
                            />
                          ) : (
                            <input
                              type="number"
                              min={0}
                              step={step}
                              value={activeQty}
                              onChange={(e) =>
                                setItemDraft(
                                  svc,
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              aria-label={`Jumlah ${svc.name}`}
                              className="st-qty-input tabular-nums"
                            />
                          )}
                          <span className="st-qty-unit">{unitLabel}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setItemDraft(svc, activeQty + step)}
                          aria-label={`Tambah ${svc.name}`}
                          className="st-qty-btn-plus"
                        >
                          <span
                            className="material-symbols-outlined"
                            aria-hidden="true"
                          >
                            add
                          </span>
                        </button>
                      </div>
                      <div
                        className={
                          calc.isMinimumApplied
                            ? "st-min-notice"
                            : "st-section-hint"
                        }
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <span>
                          {calc.isMinimumApplied
                            ? `Min. ${svc.min_qty} ${unitLabel} diterapkan`
                            : "Subtotal"}
                        </span>
                        <strong className="tabular-nums">
                          {rupiah(calc.subtotal)}
                        </strong>
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="st-btn-soft"
                      onClick={() => tambahSatu(svc)}
                    >
                      <span
                        className="material-symbols-outlined"
                        style={{ fontSize: 18 }}
                        aria-hidden="true"
                      >
                        add_shopping_cart
                      </span>
                      <span>Tambah ke Order</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Mobile Floating Draft Bar */}
      {jumlahDraft > 0 && (
        <div className="st-mobile-summary-bar no-print">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11, opacity: 0.85 }}>
              {jumlahDraft} layanan dipilih di draf
            </div>
            <div
              className="tabular-nums"
              style={{
                fontSize: 18,
                fontWeight: 700,
                fontFamily: "var(--st-font-display)",
              }}
            >
              {rupiah(estimasiTotalDraft)}
            </div>
          </div>
          <button
            type="button"
            className="st-btn-primary"
            style={{ width: "auto", minHeight: 40, padding: "8px 14px" }}
            onClick={() => router.push("/order/baru")}
          >
            <span>Lanjut Order →</span>
          </button>
        </div>
      )}
    </Shell>
  );
}
