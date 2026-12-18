"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import LaundryLogo from "@/components/LaundryLogo";
import PrinterSettingsSection from "@/components/PrinterSettingsSection";
import { useAuth } from "@/lib/useAuth";
import { supabase } from "@/lib/supabase";
import { hariIni, rupiah } from "@/lib/format";
import type { Laundry, Service, ServiceCategory } from "@/lib/types";
import {
  DEFAULT_LAUNDRY_CONFIG,
  normalizeLaundryCode,
  resolveLaundryIdentity,
  validateLaundryCode,
} from "@/lib/config";
import { formatNomorNota, tanggalKode } from "@/lib/nota";
import {
  formatUnitLabel,
  labelKategori,
  metaKategori,
  normalizeService,
  PAKET_LAYANAN_STANDAR,
  SERVICE_CATEGORIES,
  slugKategori,
  UNIT_OPTIONS,
  type NormalizedService,
} from "@/lib/pricing";

export default function Pengaturan() {
  const auth = useAuth();
  const [namaLaundry, setNamaLaundry] = useState<string>(
    DEFAULT_LAUNDRY_CONFIG.name
  );
  const [kodeLaundry, setKodeLaundry] = useState<string>(
    DEFAULT_LAUNDRY_CONFIG.code
  );
  const [taglineLaundry, setTaglineLaundry] = useState<string>(
    DEFAULT_LAUNDRY_CONFIG.tagline
  );
  const [logoUrl, setLogoUrl] = useState("");
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [pendingLogoPreview, setPendingLogoPreview] = useState("");
  const [logoMarkedForRemoval, setLogoMarkedForRemoval] = useState(false);
  const [phoneLaundry, setPhoneLaundry] = useState("");
  const [alamatLaundry, setAlamatLaundry] = useState("");
  const [kontakLaundry, setKontakLaundry] = useState("");
  const [savingLaundry, setSavingLaundry] = useState(false);
  const [services, setServices] = useState<NormalizedService[]>([]);
  const [filterCat, setFilterCat] = useState<"semua" | ServiceCategory>(
    "semua"
  );
  const [cari, setCari] = useState("");
  const [baru, setBaru] = useState({
    name: "",
    category: "cuci_komplit" as ServiceCategory,
    duration_label: "2 Hari",
    duration_days: "2",
    min_qty: "3",
    unit: "kg",
    price: "",
  });
  const [pesan, setPesan] = useState("");
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  // Daftar layanan ringkas: hanya satu form edit terbuka dalam satu waktu.
  const [terbukaId, setTerbukaId] = useState<string | null>(null);
  const [kategoriBaru, setKategoriBaru] = useState("");
  const [kategoriBaruEdit, setKategoriBaruEdit] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    if (auth.laundry) {
      const idn = resolveLaundryIdentity(auth.laundry);
      setNamaLaundry(idn.name);
      setKodeLaundry(idn.code);
      setTaglineLaundry(idn.tagline);
      setLogoUrl(idn.logo_url);
      setPhoneLaundry(idn.phone);
      setAlamatLaundry(idn.address);
      setKontakLaundry(idn.contact_info);
    }
  }, [auth.laundry]);

  const muatLayanan = useCallback(async () => {
    if (!supabase || !auth.profile) return;
    const { data } = await supabase
      .from("services")
      .select("*")
      .eq("laundry_id", auth.profile.laundry_id)
      .order("sort_order");
    setServices(((data as Service[]) ?? []).map(normalizeService));
  }, [auth.profile]);

  useEffect(() => {
    muatLayanan();
  }, [muatLayanan]);

  useEffect(() => {
    return () => {
      if (pendingLogoPreview) {
        URL.revokeObjectURL(pendingLogoPreview);
      }
    };
  }, [pendingLogoPreview]);

  function pilihFileLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    const allowedMime = new Set(["image/png", "image/jpeg", "image/webp"]);
    const allowedExt = new Set(["png", "jpg", "jpeg", "webp"]);
    if (!allowedMime.has(file.type) && !allowedExt.has(ext)) {
      setError("Format logo harus PNG, JPG, JPEG, atau WebP.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("Ukuran logo maksimal 2 MB.");
      return;
    }

    if (pendingLogoPreview) {
      URL.revokeObjectURL(pendingLogoPreview);
    }
    const preview = URL.createObjectURL(file);
    setPendingLogoFile(file);
    setPendingLogoPreview(preview);
    setLogoMarkedForRemoval(false);
    setError("");
    setPesan(
      "Pratinjau logo siap. Klik 'Simpan Identitas Laundry' untuk mengunggah dan menerapkan."
    );
  }

  function tandaiHapusLogo() {
    if (pendingLogoPreview) {
      URL.revokeObjectURL(pendingLogoPreview);
    }
    setPendingLogoFile(null);
    setPendingLogoPreview("");
    if (logoUrl) {
      setLogoMarkedForRemoval(true);
      setPesan("Logo ditandai untuk dihapus. Klik 'Simpan Identitas Laundry' untuk menyimpan.");
    } else {
      setLogoUrl("");
    }
    setError("");
  }

  function batalPerubahanLogo() {
    if (pendingLogoPreview) {
      URL.revokeObjectURL(pendingLogoPreview);
    }
    setPendingLogoFile(null);
    setPendingLogoPreview("");
    setLogoMarkedForRemoval(false);
  }

  function extractStoragePath(url: string): string | null {
    const marker = "/storage/v1/object/public/laundry-logos/";
    const idx = url.indexOf(marker);
    if (idx === -1) return null;
    return decodeURIComponent(url.slice(idx + marker.length).split("?")[0]);
  }

  async function simpanLaundry(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !auth.profile) return;
    setError("");
    setPesan("");

    const cleanName = namaLaundry.trim();
    if (!cleanName) {
      setError("Nama usaha laundry wajib diisi.");
      return;
    }

    const codeError = validateLaundryCode(kodeLaundry);
    if (codeError) {
      setError(codeError);
      return;
    }
    const cleanCode = normalizeLaundryCode(kodeLaundry);

    setSavingLaundry(true);

    // Validasi keunikan kode laundry terhadap baris lain (jika kolom code tersedia)
    const { data: dupRows, error: dupErr } = await supabase
      .from("laundries")
      .select("id")
      .ilike("code", cleanCode)
      .neq("id", auth.profile.laundry_id)
      .limit(1);

    if (!dupErr && dupRows && dupRows.length > 0) {
      setSavingLaundry(false);
      setError(`Kode laundry "${cleanCode}" sudah digunakan. Pilih kode lain.`);
      return;
    }

    const previousLogoUrl = (auth.laundry?.logo_url || "").trim();
    let finalLogoUrl = logoMarkedForRemoval ? "" : logoUrl.trim();

    // Unggah logo baru ke Supabase Storage bucket 'laundry-logos' jika ada file tertunda
    if (pendingLogoFile) {
      const ext =
        pendingLogoFile.name.split(".").pop()?.toLowerCase() || "png";
      const path = `${auth.profile.laundry_id}/logo-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("laundry-logos")
        .upload(path, pendingLogoFile, {
          upsert: false,
          contentType: pendingLogoFile.type,
        });

      if (upErr) {
        setSavingLaundry(false);
        setError(
          "Gagal mengunggah logo ke Supabase Storage: " +
            upErr.message +
            " (Pastikan migrasi bucket 'laundry-logos' sudah dijalankan, atau masukkan URL logo secara manual)."
        );
        return;
      }

      const { data: pub } = supabase.storage
        .from("laundry-logos")
        .getPublicUrl(path);
      finalLogoUrl = pub.publicUrl;
    }

    const fullPayload = {
      name: cleanName,
      code: cleanCode,
      tagline: taglineLaundry.trim() || DEFAULT_LAUNDRY_CONFIG.tagline,
      logo_url: finalLogoUrl,
      phone: phoneLaundry.trim(),
      address: alamatLaundry.trim(),
      contact_info: kontakLaundry.trim(),
    };

    let { data: updatedFull, error: err1 } = await supabase
      .from("laundries")
      .update(fullPayload)
      .eq("id", auth.profile.laundry_id)
      .select()
      .single();

    // Fallback bila kolom tagline belum dimigrasi, tetap simpan code/logo_url/contact_info
    if (
      err1 &&
      (err1.code === "42703" ||
        err1.code === "PGRST204" ||
        err1.message.toLowerCase().includes("tagline"))
    ) {
      const withoutTagline = {
        name: cleanName,
        code: cleanCode,
        logo_url: finalLogoUrl,
        phone: phoneLaundry.trim(),
        address: alamatLaundry.trim(),
        contact_info: kontakLaundry.trim(),
      };
      const retry = await supabase
        .from("laundries")
        .update(withoutTagline)
        .eq("id", auth.profile.laundry_id)
        .select()
        .single();
      updatedFull = retry.data;
      err1 = retry.error;
    }

    if (!err1 && updatedFull) {
      // Hapus file logo lama dari Supabase Storage jika diganti atau dihapus
      if (previousLogoUrl && previousLogoUrl !== finalLogoUrl) {
        const oldPath = extractStoragePath(previousLogoUrl);
        if (oldPath) {
          await supabase.storage.from("laundry-logos").remove([oldPath]);
        }
      }
      if (pendingLogoPreview) {
        URL.revokeObjectURL(pendingLogoPreview);
      }
      setPendingLogoFile(null);
      setPendingLogoPreview("");
      setLogoMarkedForRemoval(false);
      setLogoUrl(finalLogoUrl);
      setSavingLaundry(false);
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent<Laundry>("laundry-updated", {
            detail: updatedFull as Laundry,
          })
        );
      }
      setPesan("Identitas laundry dan logo berhasil disimpan.");
      return;
    }

    if (err1?.code === "23505") {
      setSavingLaundry(false);
      setError(`Kode laundry "${cleanCode}" sudah terdaftar. Pilih kode unik lainnya.`);
      return;
    }

    // Fallback aman apabila migrasi kolom baru belum dijalankan di Supabase
    if (
      err1 &&
      (err1.code === "42703" ||
        err1.code === "PGRST204" ||
        err1.message.toLowerCase().includes("column"))
    ) {
      const { data: updatedBasic, error: err2 } = await supabase
        .from("laundries")
        .update({
          name: cleanName,
          phone: phoneLaundry.trim(),
          address: alamatLaundry.trim(),
        })
        .eq("id", auth.profile.laundry_id)
        .select()
        .single();
      setSavingLaundry(false);
      if (err2) {
        setError(err2.message);
        return;
      }
      if (updatedBasic && typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent<Laundry>("laundry-updated", {
            detail: updatedBasic as Laundry,
          })
        );
      }
      setPesan(
        "Nama, WhatsApp, dan alamat tersimpan. Jalankan file migrasi supabase/migrations/20261216_identitas_laundry_dinamis.sql untuk menyimpan kode laundry, logo, dan kontak tambahan."
      );
      return;
    }

    setSavingLaundry(false);
    setError(err1?.message ?? "Gagal menyimpan profil laundry.");
  }

  async function hapusLayanan(svc: NormalizedService) {
    if (!supabase) return;
    const yakin = window.confirm(
      `Hapus layanan "${svc.name}"? Nota lama tetap aman.`
    );
    if (!yakin) return;
    setSavingId(svc.id);
    setError("");
    setPesan("");
    const { error: err } = await supabase
      .from("services")
      .delete()
      .eq("id", svc.id);
    setSavingId(null);
    if (err) {
      setError(err.message);
      return;
    }
    setServices((prev) => prev.filter((x) => x.id !== svc.id));
    setPesan(`Layanan "${svc.name}" dihapus.`);
  }

  async function simpanLayanan(svc: NormalizedService) {
    if (!supabase) return;
    setSavingId(svc.id);
    setError("");
    setPesan("");

    const kategoriEdit =
      svc.category === "__baru"
        ? slugKategori(kategoriBaruEdit[svc.id] ?? "")
        : svc.category;
    if (!kategoriEdit) {
      setError("Isi nama kategori baru dulu.");
      return;
    }
    const fullPayload = {
      name: svc.name.trim(),
      category: kategoriEdit,
      duration_label: svc.duration_label.trim(),
      duration_days: Math.max(0, Number(svc.duration_days) || 0),
      min_qty: Math.max(0, Number(svc.min_qty) || 0),
      unit: svc.unit.trim() || "kg",
      price: Math.max(0, Number(svc.price) || 0),
      is_active: svc.is_active,
    };

    const { error: err1 } = await supabase
      .from("services")
      .update(fullPayload)
      .eq("id", svc.id);

    if (!err1) {
      setSavingId(null);
      setPesan(`Layanan "${svc.name}" tersimpan.`);
      return;
    }

    if (
      err1.code === "42703" ||
      err1.code === "PGRST204" ||
      err1.message.toLowerCase().includes("column")
    ) {
      const safeUnit =
        svc.unit === "kg" || svc.unit === "pcs" ? svc.unit : "pcs";
      const { error: err2 } = await supabase
        .from("services")
        .update({
          name: svc.name.trim(),
          unit: safeUnit,
          price: Math.max(0, Number(svc.price) || 0),
          is_active: svc.is_active,
        })
        .eq("id", svc.id);
      setSavingId(null);
      if (err2) setError(err2.message);
      else
        setPesan(
          `Harga & status "${svc.name}" tersimpan. Jalankan file migrasi supabase/migrations/20261216_layanan_terstruktur.sql di Supabase untuk menyimpan kolom kategori, durasi, dan minimum berat.`
        );
      return;
    }

    setSavingId(null);
    setError(err1.message);
  }

  async function tambahLayanan(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !auth.profile) return;
    setError("");
    setPesan("");

    const kategoriDipakai =
      baru.category === "__baru"
        ? slugKategori(kategoriBaru)
        : baru.category;
    if (!kategoriDipakai) {
      setError("Isi nama kategori baru dulu.");
      return;
    }
    const fullRow = {
      laundry_id: auth.profile.laundry_id,
      name: baru.name.trim(),
      category: kategoriDipakai,
      duration_label: baru.duration_label.trim(),
      duration_days: Math.max(0, parseInt(baru.duration_days, 10) || 0),
      min_qty: Math.max(0, parseFloat(baru.min_qty) || 1),
      unit: baru.unit.trim() || "kg",
      price: Math.max(0, parseFloat(baru.price) || 0),
      sort_order: services.length + 1,
    };

    const { error: err1 } = await supabase.from("services").insert(fullRow);

    if (err1) {
      if (
        err1.code === "42703" ||
        err1.code === "PGRST204" ||
        err1.message.toLowerCase().includes("column")
      ) {
        const safeUnit =
          baru.unit === "kg" || baru.unit === "pcs" ? baru.unit : "pcs";
        const { error: err2 } = await supabase.from("services").insert({
          laundry_id: auth.profile.laundry_id,
          name: baru.name.trim(),
          unit: safeUnit,
          price: Math.max(0, parseFloat(baru.price) || 0),
          sort_order: services.length + 1,
        });
        if (err2) {
          setError(err2.message);
          return;
        }
        setPesan(
          "Layanan baru ditambahkan (mode kompatibel). Jalankan migrasi SQL untuk dukungan penuh durasi & minimum berat."
        );
      } else {
        setError(err1.message);
        return;
      }
    } else {
      setPesan("Layanan baru ditambahkan.");
    }

    setKategoriBaru("");
    setBaru({
      name: "",
      category: "cuci_komplit",
      duration_label: "2 Hari",
      duration_days: "2",
      min_qty: "3",
      unit: "kg",
      price: "",
    });
    muatLayanan();
  }

  async function terapkanPaketStandar() {
    if (!supabase || !auth.profile) return;
    setSeeding(true);
    setError("");
    setPesan("");
    const existingNames = new Set(
      services.map((s) => s.name.trim().toLowerCase())
    );
    const missing = PAKET_LAYANAN_STANDAR.filter(
      (t) => !existingNames.has(t.name.toLowerCase())
    );
    if (missing.length === 0) {
      setSeeding(false);
      setPesan("Semua paket layanan standar sudah tersedia.");
      return;
    }

    const rowsFull = missing.map((m) => ({
      laundry_id: auth.profile!.laundry_id,
      ...m,
    }));

    const { error: err1 } = await supabase.from("services").insert(rowsFull);
    if (err1) {
      if (
        err1.code === "42703" ||
        err1.code === "PGRST204" ||
        err1.message.toLowerCase().includes("column") ||
        err1.code === "23514"
      ) {
        const rowsBasic = missing.map((m) => ({
          laundry_id: auth.profile!.laundry_id,
          name: m.name,
          unit: m.unit === "kg" ? "kg" : "pcs",
          price: m.price,
          sort_order: m.sort_order,
        }));
        const { error: err2 } = await supabase
          .from("services")
          .insert(rowsBasic);
        setSeeding(false);
        if (err2) {
          setError(err2.message);
          return;
        }
        setPesan(
          `${missing.length} paket layanan standar ditambahkan. Jalankan file migrasi SQL agar kolom kategori & minimum berat ikut tersimpan.`
        );
        muatLayanan();
        return;
      }
      setSeeding(false);
      setError(err1.message);
      return;
    }

    setSeeding(false);
    setPesan(`${missing.length} paket layanan standar berhasil ditambahkan.`);
    muatLayanan();
  }

  function ubahBaris(id: string, patch: Partial<NormalizedService>) {
    setServices((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  }

  const daftarKategori = useMemo(() => {
    const ids = SERVICE_CATEGORIES.map((c) => c.id);
    services.forEach((sv) => {
      if (sv.category && !ids.includes(sv.category)) ids.push(sv.category);
    });
    return ids.map((id) => ({ id, label: labelKategori(id) }));
  }, [services]);

  const catCounts = useMemo(() => {
    const map: Record<string, number> = {};
    services.forEach((s) => {
      map[s.category] = (map[s.category] ?? 0) + 1;
    });
    return map;
  }, [services]);

  const layananTerfilter = useMemo(() => {
    return services.filter((s) => {
      if (filterCat !== "semua" && s.category !== filterCat) return false;
      if (!cari.trim()) return true;
      const q = cari.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.duration_label.toLowerCase().includes(q) ||
        s.unit.toLowerCase().includes(q)
      );
    });
  }, [services, filterCat, cari]);

  const aktifCount = services.filter((s) => s.is_active).length;
  const kiloanCount = services.filter((s) => s.unit === "kg").length;
  const nonKiloanCount = services.length - kiloanCount;
  const currentIdentity = resolveLaundryIdentity(auth.laundry);

  return (
    <Shell auth={auth}>
      <div className="st-settings-page">
      <div className="st-page-head no-print">
        <div>
          <span className="st-eyebrow-pill">KONFIGURASI TOKO &amp; TARIF</span>
          <h1 className="st-display-title">
            Pengaturan <span>Laundry &amp; Tarif</span>
          </h1>
          <p className="st-page-subtitle">
            Kelola profil toko, harga per durasi, minimum berat, dan satuan
            layanan secara terstruktur tanpa mengubah kode.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <a href="#pengaturan-printer" className="st-btn-outline">
            <span
              className="material-symbols-outlined"
              style={{ fontSize: 18 }}
              aria-hidden="true"
            >
              print
            </span>
            <span>Pengaturan Printer</span>
          </a>
          <Link href="/katalog" className="st-btn-outline">
            <span
              className="material-symbols-outlined"
              style={{ fontSize: 18 }}
              aria-hidden="true"
            >
              visibility
            </span>
            <span>Lihat Katalog</span>
          </Link>
          <button
            type="button"
            className="st-btn-primary"
            style={{ width: "auto" }}
            onClick={terapkanPaketStandar}
            disabled={seeding}
          >
            <span
              className="material-symbols-outlined"
              style={{ fontSize: 18 }}
              aria-hidden="true"
            >
              auto_awesome
            </span>
            <span>
              {seeding ? "Menambahkan..." : "Isi Paket Standar Lengkap"}
            </span>
          </button>
        </div>
      </div>

      {/* 3 Summary Cards */}
      <section className="st-grid-3 st-mobile-2col no-print" style={{ marginBottom: 18 }}>
        <article className="st-stat-card-rich">
          <div>
            <span className="st-kpi-label">LAYANAN AKTIF</span>
            <div
              className="st-kpi-value tabular-nums"
              style={{ color: "var(--st-primary)", marginTop: 4 }}
            >
              {aktifCount} / {services.length}
            </div>
            <span className="st-kpi-sub">Tersedia di kasir &amp; katalog</span>
          </div>
          <div className="st-stat-icon-box st-stat-icon-blue">
            <span className="material-symbols-outlined" aria-hidden="true">
              check_circle
            </span>
          </div>
        </article>

        <article className="st-stat-card-rich">
          <div>
            <span className="st-kpi-label">PAKET KILOAN</span>
            <div
              className="st-kpi-value tabular-nums"
              style={{ color: "var(--st-secondary)", marginTop: 4 }}
            >
              {kiloanCount} Paket
            </div>
            <span className="st-kpi-sub">
              Cuci Komplit, Cuci Lipat, Setrika
            </span>
          </div>
          <div className="st-stat-icon-box st-stat-icon-teal">
            <span className="material-symbols-outlined" aria-hidden="true">
              scale
            </span>
          </div>
        </article>

        <article className="st-stat-card-rich">
          <div>
            <span className="st-kpi-label">LAYANAN SATUAN / KHUSUS</span>
            <div className="st-kpi-value tabular-nums" style={{ marginTop: 4 }}>
              {nonKiloanCount} Item
            </div>
            <span className="st-kpi-sub">
              Diisi manual saat order
            </span>
          </div>
          <div className="st-stat-icon-box st-stat-icon-navy">
            <span className="material-symbols-outlined" aria-hidden="true">
              dry_cleaning
            </span>
          </div>
        </article>
      </section>

      {pesan && (
        <div className="st-feedback-ok no-print" style={{ marginBottom: 14 }}>
          <span
            className="material-symbols-outlined"
            style={{ fontSize: 18 }}
            aria-hidden="true"
          >
            check_circle
          </span>
          <span>{pesan}</span>
        </div>
      )}
      {error && (
        <div className="st-feedback-err no-print" style={{ marginBottom: 14 }}>
          <span
            className="material-symbols-outlined"
            style={{ fontSize: 18 }}
            aria-hidden="true"
          >
            error
          </span>
          <span>{error}</span>
        </div>
      )}

      {/* Store Profile + Add New Service Split */}
      <div className="st-settings-split no-print">
        <form
          id="identitas-laundry"
          className="st-card"
          onSubmit={simpanLaundry}
          style={{
            marginBottom: 0,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="st-quick-tile-icon">
              <span className="material-symbols-outlined" aria-hidden="true">
                storefront
              </span>
            </div>
            <div>
              <h2 className="st-section-h2">Identitas Laundry</h2>
              <span className="st-section-hint">
                Tampil di header, login, nota digital, nota cetak &amp; WhatsApp
              </span>
            </div>
          </div>

          <div className="st-grid-2">
            <label className="st-field" htmlFor="namaLaundry">
              <span className="st-field-label">Nama usaha laundry</span>
              <input
                id="namaLaundry"
                className="st-input"
                placeholder="Contoh: RR46 Laundry"
                value={namaLaundry}
                onChange={(e) => setNamaLaundry(e.target.value)}
                required
              />
            </label>

            <label className="st-field" htmlFor="kodeLaundry">
              <span className="st-field-label">
                Kode laundry (2–10 huruf/angka)
              </span>
              <input
                id="kodeLaundry"
                className="st-input st-input-mono"
                placeholder="RR46"
                maxLength={10}
                value={kodeLaundry}
                onChange={(e) =>
                  setKodeLaundry(normalizeLaundryCode(e.target.value))
                }
                required
              />
            </label>
          </div>

          <label className="st-field" htmlFor="taglineLaundry">
            <span className="st-field-label">Tagline struk (opsional)</span>
            <input
              id="taglineLaundry"
              className="st-input"
              placeholder={DEFAULT_LAUNDRY_CONFIG.tagline}
              value={taglineLaundry}
              onChange={(e) => setTaglineLaundry(e.target.value)}
            />
          </label>

          <div
            style={{
              padding: "8px 12px",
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
            <span className="st-section-hint">Format nomor nota:</span>
            <strong className="st-td-code tabular-nums">
              {formatNomorNota(tanggalKode(hariIni()), 1, kodeLaundry)}
            </strong>
          </div>

          {/* Logo Usaha (Supabase Storage / URL) */}
          <div
            style={{
              padding: 12,
              borderRadius: 10,
              background: "var(--st-surface)",
              border: "1px solid var(--st-outline-variant)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <LaundryLogo
                src={
                  logoMarkedForRemoval
                    ? ""
                    : pendingLogoPreview || logoUrl
                }
                alt={`Logo ${namaLaundry || DEFAULT_LAUNDRY_CONFIG.name}`}
                size={64}
              />

              <div style={{ flex: 1, minWidth: 160 }}>
                <div className="st-field-label">Logo Laundry</div>
                <div className="st-section-hint">
                  Format PNG, JPG, JPEG, atau WebP (maks. 2 MB).
                </div>
                {pendingLogoFile && (
                  <div
                    className="st-section-hint"
                    style={{ color: "var(--st-primary)", fontWeight: 600 }}
                  >
                    Pratinjau baru: {pendingLogoFile.name} (belum disimpan)
                  </div>
                )}
                {logoMarkedForRemoval && (
                  <div
                    className="st-section-hint"
                    style={{ color: "#93000a", fontWeight: 600 }}
                  >
                    Logo akan dihapus setelah disimpan.
                  </div>
                )}
              </div>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <label
                  className="st-btn-outline"
                  style={{
                    minHeight: 36,
                    padding: "6px 12px",
                    fontSize: 12,
                    margin: 0,
                  }}
                >
                  <span
                    className="material-symbols-outlined"
                    style={{ fontSize: 16 }}
                    aria-hidden="true"
                  >
                    upload
                  </span>
                  <span>
                    {pendingLogoPreview || (logoUrl && !logoMarkedForRemoval)
                      ? "Ganti Logo"
                      : "Unggah Logo"}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                    onChange={pilihFileLogo}
                    disabled={savingLaundry}
                    style={{ display: "none" }}
                  />
                </label>
                {(pendingLogoPreview || (logoUrl && !logoMarkedForRemoval)) && (
                  <button
                    type="button"
                    className="st-btn-outline"
                    style={{ minHeight: 36, padding: "6px 10px", fontSize: 12 }}
                    onClick={tandaiHapusLogo}
                    disabled={savingLaundry}
                  >
                    Hapus Logo
                  </button>
                )}
                {(pendingLogoFile || logoMarkedForRemoval) && (
                  <button
                    type="button"
                    className="st-btn-outline"
                    style={{ minHeight: 36, padding: "6px 10px", fontSize: 12 }}
                    onClick={batalPerubahanLogo}
                    disabled={savingLaundry}
                  >
                    Batal
                  </button>
                )}
              </div>
            </div>

            <label className="st-field" htmlFor="logoUrl">
              <span className="st-field-label">URL Logo (opsional)</span>
              <input
                id="logoUrl"
                type="url"
                className="st-input"
                placeholder="https://... atau hasil unggah Supabase Storage"
                value={logoUrl}
                onChange={(e) => {
                  setLogoMarkedForRemoval(false);
                  setLogoUrl(e.target.value);
                }}
              />
            </label>
          </div>

          <div className="st-grid-2">
            <label className="st-field" htmlFor="phoneLaundry">
              <span className="st-field-label">Nomor WhatsApp laundry</span>
              <input
                id="phoneLaundry"
                type="tel"
                className="st-input st-input-mono"
                value={phoneLaundry}
                onChange={(e) => setPhoneLaundry(e.target.value)}
              />
            </label>

            <label className="st-field" htmlFor="kontakLaundry">
              <span className="st-field-label">
                Info kontak / jam buka (opsional)
              </span>
              <input
                id="kontakLaundry"
                className="st-input"
                placeholder="Contoh: Buka 07.00–21.00 · @rr46laundry"
                value={kontakLaundry}
                onChange={(e) => setKontakLaundry(e.target.value)}
              />
            </label>
          </div>

          <label className="st-field" htmlFor="alamatLaundry">
            <span className="st-field-label">Alamat lengkap</span>
            <input
              id="alamatLaundry"
              className="st-input"
              value={alamatLaundry}
              onChange={(e) => setAlamatLaundry(e.target.value)}
            />
          </label>
          <button
            type="submit"
            className="st-btn-primary"
            disabled={savingLaundry}
          >
            {savingLaundry ? "Menyimpan..." : "Simpan Identitas Laundry"}
          </button>
        </form>

        <form
          className="st-card"
          onSubmit={tambahLayanan}
          style={{
            marginBottom: 0,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="st-quick-tile-icon">
              <span className="material-symbols-outlined" aria-hidden="true">
                add_business
              </span>
            </div>
            <div>
              <h2 className="st-section-h2">Tambah Layanan Baru</h2>
              <span className="st-section-hint">
                Atur kategori, durasi pengerjaan, satuan &amp; batas minimum
              </span>
            </div>
          </div>

          <div className="st-grid-2">
            <label className="st-field" htmlFor="baruCat">
              <span className="st-field-label">Kategori</span>
              <select
                id="baruCat"
                className="st-input"
                value={baru.category}
                onChange={(e) =>
                  setBaru({ ...baru, category: e.target.value, unit: "kg" })
                }
              >
                {daftarKategori.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
                <option value="__baru">Kategori baru...</option>
              </select>
              {baru.category === "__baru" && (
                <input
                  className="st-input"
                  style={{ marginTop: 8 }}
                  placeholder="Nama kategori, mis. Cuci Kering"
                  value={kategoriBaru}
                  onChange={(e) => setKategoriBaru(e.target.value)}
                  required
                />
              )}
            </label>

            <label className="st-field" htmlFor="baruNama">
              <span className="st-field-label">Nama layanan</span>
              <input
                id="baruNama"
                className="st-input"
                placeholder="Mis. Cuci Komplit · 3 Hari"
                value={baru.name}
                onChange={(e) => setBaru({ ...baru, name: e.target.value })}
                required
              />
            </label>
          </div>

          <div className="st-grid-2">
            <label className="st-field" htmlFor="baruDurasi">
              <span className="st-field-label">Label durasi</span>
              <input
                id="baruDurasi"
                className="st-input"
                placeholder="3 Hari / 2 Hari / 1 Hari / Kilat"
                value={baru.duration_label}
                onChange={(e) =>
                  setBaru({ ...baru, duration_label: e.target.value })
                }
              />
            </label>

            <label className="st-field" htmlFor="baruHari">
              <span className="st-field-label">Estimasi selesai (hari)</span>
              <input
                id="baruHari"
                type="number"
                min={0}
                className="st-input st-input-mono"
                value={baru.duration_days}
                onChange={(e) =>
                  setBaru({ ...baru, duration_days: e.target.value })
                }
              />
            </label>
          </div>

          <div className="st-grid-3 st-mobile-2col">
            <label className="st-field" htmlFor="baruUnit">
              <span className="st-field-label">Satuan</span>
              <select
                id="baruUnit"
                className="st-input"
                value={baru.unit}
                onChange={(e) => setBaru({ ...baru, unit: e.target.value })}
              >
                {UNIT_OPTIONS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="st-field" htmlFor="baruMin">
              <span className="st-field-label">Minimum berat/item</span>
              <input
                id="baruMin"
                type="number"
                min={0}
                step={0.5}
                className="st-input st-input-mono"
                value={baru.min_qty}
                onChange={(e) => setBaru({ ...baru, min_qty: e.target.value })}
              />
            </label>

            <label className="st-field" htmlFor="baruHarga">
              <span className="st-field-label">Harga (Rp)</span>
              <input
                id="baruHarga"
                type="number"
                min={0}
                step={500}
                className="st-input st-input-mono"
                value={baru.price}
                onChange={(e) => setBaru({ ...baru, price: e.target.value })}
                required
              />
            </label>
          </div>

          <button type="submit" className="st-btn-primary">
            Tambah Layanan
          </button>
        </form>
      </div>

      {/* Daftar & Edit Layanan */}
      <div className="st-card no-print">
        <div className="st-section-head" style={{ marginBottom: 12 }}>
          <div>
            <h2 className="st-section-h2">
              Daftar Layanan &amp; <span>Aturan Tarif</span>
            </h2>
            <p className="st-section-hint" style={{ margin: "2px 0 0" }}>
              Klik <strong>Ubah</strong> untuk edit tarif.
            </p>
          </div>
          <span className="st-badge-tag tabular-nums">
            {layananTerfilter.length} layanan tampil
          </span>
        </div>

        <div style={{ marginBottom: 12 }}>
          <input
            type="search"
            placeholder="Cari layanan..."
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            className="st-input"
            aria-label="Cari layanan di pengaturan"
          />
        </div>

        <div className="st-chip-row" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className={filterCat === "semua" ? "st-chip active" : "st-chip"}
            onClick={() => setFilterCat("semua")}
          >
            Semua ({services.length})
          </button>
          {daftarKategori.map((c) => (
            <button
              key={c.id}
              type="button"
              className={filterCat === c.id ? "st-chip active" : "st-chip"}
              onClick={() => setFilterCat(c.id)}
            >
              {c.label} ({catCounts[c.id] ?? 0})
            </button>
          ))}
        </div>

        {layananTerfilter.length === 0 ? (
          <p className="st-section-hint" style={{ margin: 0 }}>
            Tidak ada layanan di kategori ini.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {layananTerfilter.map((svc) => {
              const catMeta = metaKategori(svc.category);
              const terbuka = terbukaId === svc.id;
              return (
                <div
                  key={svc.id}
                  style={{
                    border: "1px solid var(--st-outline-variant)",
                    borderRadius: 12,
                    padding: terbuka ? 14 : "10px 14px",
                    background: svc.is_active
                      ? "var(--st-surface-container-lowest)"
                      : "var(--st-surface)",
                    display: "flex",
                    flexDirection: "column",
                    gap: terbuka ? 12 : 0,
                  }}
                >
                  {/* Baris ringkas */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ flex: "1 1 160px", minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: 14,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {svc.name}
                        {svc.duration_label ? ` (${svc.duration_label})` : ""}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--st-on-surface-variant, #64748b)" }}>
                        {catMeta.label} · {rupiah(svc.price)}/{formatUnitLabel(svc.unit)}
                      </div>
                    </div>
                    <span
                      className={
                        svc.is_active
                          ? "st-badge-tag st-badge-teal"
                          : "st-badge-tag st-badge-unpaid"
                      }
                    >
                      {svc.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                    <button
                      type="button"
                      style={{
                        minHeight: 36,
                        padding: "6px 14px",
                        borderRadius: 10,
                        border: "1px solid #dbeafe",
                        background: "#eff6ff",
                        color: "#0b2d61",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                      onClick={() => setTerbukaId(terbuka ? null : svc.id)}
                    >
                      {terbuka ? "Tutup" : "Ubah"}
                    </button>
                  </div>
                  {terbuka && (
                    <>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <span className="st-badge-tag">
                      <span
                        className="material-symbols-outlined"
                        style={{ fontSize: 14 }}
                        aria-hidden="true"
                      >
                        {catMeta.icon}
                      </span>
                      <span>{catMeta.label}</span>
                    </span>
                    <span
                      className={
                        svc.is_active
                          ? "st-badge-tag st-badge-teal"
                          : "st-badge-tag st-badge-unpaid"
                      }
                    >
                      {svc.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>

                  <div className="st-grid-2">
                    <label className="st-field">
                      <span className="st-field-label">Nama layanan</span>
                      <input
                        className="st-input"
                        value={svc.name}
                        onChange={(e) =>
                          ubahBaris(svc.id, { name: e.target.value })
                        }
                      />
                    </label>

                    <label className="st-field">
                      <span className="st-field-label">Kategori</span>
                      <select
                        className="st-input"
                        value={svc.category}
                        onChange={(e) =>
                          ubahBaris(svc.id, {
                            category: e.target.value as ServiceCategory,
                          })
                        }
                      >
                        {daftarKategori.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                        <option value="__baru">Kategori baru...</option>
                      </select>
                      {svc.category === "__baru" && (
                        <input
                          className="st-input"
                          style={{ marginTop: 8 }}
                          placeholder="Nama kategori, mis. Cuci Kering"
                          value={kategoriBaruEdit[svc.id] ?? ""}
                          onChange={(e) =>
                            setKategoriBaruEdit((prev) => ({
                              ...prev,
                              [svc.id]: e.target.value,
                            }))
                          }
                        />
                      )}
                    </label>
                  </div>

                  <div className="st-grid-4">
                    <label className="st-field">
                      <span className="st-field-label">Durasi</span>
                      <input
                        className="st-input"
                        value={svc.duration_label}
                        onChange={(e) =>
                          ubahBaris(svc.id, { duration_label: e.target.value })
                        }
                      />
                    </label>

                    <label className="st-field">
                      <span className="st-field-label">Est. (hari)</span>
                      <input
                        type="number"
                        min={0}
                        className="st-input st-input-mono"
                        value={svc.duration_days}
                        onChange={(e) =>
                          ubahBaris(svc.id, {
                            duration_days: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </label>

                    <label className="st-field">
                      <span className="st-field-label">Satuan</span>
                      <select
                        className="st-input"
                        value={svc.unit}
                        onChange={(e) =>
                          ubahBaris(svc.id, { unit: e.target.value })
                        }
                      >
                        {UNIT_OPTIONS.map((u) => (
                          <option key={u.value} value={u.value}>
                            {u.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="st-field">
                      <span className="st-field-label">Minimum</span>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        className="st-input st-input-mono"
                        value={svc.min_qty}
                        onChange={(e) =>
                          ubahBaris(svc.id, {
                            min_qty: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </label>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "flex-end",
                      justifyContent: "space-between",
                      gap: 10,
                      paddingTop: 6,
                      borderTop: "1px solid var(--st-surface-dim)",
                    }}
                  >
                    <label className="st-field" style={{ flex: "1 1 160px" }}>
                      <span className="st-field-label">
                        Tarif: {rupiah(svc.price)}/{formatUnitLabel(svc.unit)}
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={500}
                        className="st-input st-input-mono"
                        value={svc.price}
                        onChange={(e) =>
                          ubahBaris(svc.id, {
                            price: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </label>

                    <div
                      style={{ display: "flex", alignItems: "center", gap: 12 }}
                    >
                      <label
                        style={{
                          margin: 0,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          fontWeight: 600,
                          fontSize: 13,
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          style={{ width: 18, height: 18, margin: 0 }}
                          checked={svc.is_active}
                          onChange={(e) =>
                            ubahBaris(svc.id, { is_active: e.target.checked })
                          }
                        />
                        <span>Aktif</span>
                      </label>

                      <button
                        type="button"
                        className="st-btn-primary"
                        style={{
                          width: "auto",
                          minHeight: 42,
                          padding: "8px 18px",
                        }}
                        disabled={savingId === svc.id}
                        onClick={() => simpanLayanan(svc)}
                      >
                        {savingId === svc.id ? "Menyimpan..." : "Simpan"}
                      </button>
                      <button
                        type="button"
                        style={{
                          width: "auto",
                          minHeight: 42,
                          padding: "8px 18px",
                          borderRadius: 10,
                          border: "1px solid #fecaca",
                          background: "#fef2f2",
                          color: "#b91c1c",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                        disabled={savingId === svc.id}
                        onClick={() => hapusLayanan(svc)}
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pengaturan Printer Thermal Bluetooth (RawBT / Web Bluetooth BLE / Browser) */}
      <PrinterSettingsSection
        identity={currentIdentity}
        cashierName={auth.profile?.name || "Kasir"}
      />
      </div>
    </Shell>
  );
}
