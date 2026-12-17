"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Shell from "@/components/Shell";
import LaundryLogo from "@/components/LaundryLogo";
import ThermalReceipt, {
  type ThermalReceiptItem,
} from "@/components/ThermalReceipt";
import WaNotaImageModal from "@/components/WaNotaImageModal";
import {
  generateNotaImage,
  shareNotaImageDirect,
  type GeneratedNotaImage,
  type NotaImagePayload,
} from "@/lib/notaImage";
import { useAuth } from "@/lib/useAuth";
import { supabase } from "@/lib/supabase";
import { hariIni, linkWa, rupiah, tambahHari, tanggal } from "@/lib/format";
import type { Order, PaymentStatus, Service, ServiceCategory } from "@/lib/types";
import { STATUS_LABEL } from "@/lib/types";
import {
  buildWaNotaMessage,
  formatNomorNota,
  nextSequenceFromNumbers,
  tanggalKode,
} from "@/lib/nota";
import {
  executeThermalPrint,
  RAWBT_PLAYSTORE_URL,
  type ThermalPrintResult,
} from "@/lib/bluetoothPrinter";
import { saveThermalMeta } from "@/lib/thermal";
import { resolveLaundryIdentity } from "@/lib/config";
import {
  CATEGORY_MAP,
  clearOrderDraft,
  formatUnitLabel,
  hitungTagihanItem,
  loadOrderDraft,
  MAIN_KILOAN_CATEGORIES,
  normalizeService,
  saveOrderDraft,
  SERVICE_CATEGORIES,
  type DraftOrderItem,
  type NormalizedService,
} from "@/lib/pricing";

export default function OrderBaru() {
  const auth = useAuth();
  const identity = resolveLaundryIdentity(auth.laundry);
  const router = useRouter();
  const [services, setServices] = useState<NormalizedService[]>([]);
  // Multi-layanan: 1 nota bisa berisi banyak layanan (kiloan + satuan).
  // Kunci record adalah serviceId; entri qty 0 berarti varian dipilih tapi belum ada jumlah.
  const [selectedItems, setSelectedItems] = useState<
    Record<string, DraftOrderItem>
  >({});
  const [extraCatFilter, setExtraCatFilter] = useState<
    "semua" | ServiceCategory
  >("semua");
  const [showExtraPicker, setShowExtraPicker] = useState(false);
  // Satu kartu kiloan tampil; kategori dipilih lewat chip bergulir di atasnya.
  const [kategoriUtamaAktif, setKategoriUtamaAktif] = useState<string | null>(
    null
  );

  const [nama, setNama] = useState("");
  const [phone, setPhone] = useState("");
  // Pelanggan lama tersimpan: kasir cukup ketik nama, nomor WA terisi sendiri
  const [pelangganTersimpan, setPelangganTersimpan] = useState<
    { id: string; name: string; phone: string }[]
  >([]);
  const [saranTerbuka, setSaranTerbuka] = useState(false);
  const [pelangganTerpilih, setPelangganTerpilih] = useState(false);
  const [estimasi, setEstimasi] = useState(tambahHari(hariIni(), 2));
  const [estimasiManual, setEstimasiManual] = useState(false);
  const [bayar, setBayar] = useState<PaymentStatus>("belum_lunas");
  const [uangBayarInput, setUangBayarInput] = useState("");
  const [catatan, setCatatan] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [antrean, setAntrean] = useState<Order[]>([]);
  const [previewNomor, setPreviewNomor] = useState(() =>
    formatNomorNota(tanggalKode(hariIni()), 1, identity.code)
  );
  const [sukses, setSukses] = useState<{
    orderNumber: string;
    token: string;
    total: number;
    paidAmount: number;
    paymentStatus: PaymentStatus;
    estimatedDone: string;
    customerName: string;
    customerPhone: string;
    notes: string;
    items: ThermalReceiptItem[];
    createdAt: string;
  } | null>(null);
  const [printingThermal, setPrintingThermal] = useState(false);
  const [sharingWa, setSharingWa] = useState(false);
  const [showWaModal, setShowWaModal] = useState(false);
  const [preGeneratedWaImage, setPreGeneratedWaImage] =
    useState<GeneratedNotaImage | null>(null);
  const [waModalInitNotice, setWaModalInitNotice] = useState<{
    tone: "info" | "warn" | "err";
    text: string;
  } | null>(null);
  const [waInlineNotice, setWaInlineNotice] = useState<{
    tone: "info" | "warn" | "err";
    text: string;
  } | null>(null);
  const [printFeedback, setPrintFeedback] = useState<{
    tone: "info" | "warn" | "err";
    text: string;
    showPlayStore?: boolean;
    showBrowserFallback?: boolean;
  } | null>(null);

  useEffect(() => {
    const loadedDraft = loadOrderDraft();
    const entries = Object.values(loadedDraft).filter(
      (item) => item && item.qty > 0
    );
    if (entries.length > 0) {
      const restored: Record<string, DraftOrderItem> = {};
      entries.forEach((item) => {
        restored[item.serviceId] = item;
      });
      setSelectedItems(restored);
      saveOrderDraft(restored);
    }
  }, []);

  useEffect(() => {
    if (!supabase || !auth.profile) return;
    const laundryId = auth.profile.laundry_id;
    supabase
      .from("services")
      .select("*")
      .eq("laundry_id", laundryId)
      .eq("is_active", true)
      .order("sort_order")
      .then(({ data }) => {
        const list = ((data as Service[]) ?? []).map(normalizeService);
        setServices(list);
        const loadedDraft = loadOrderDraft();
        const validEntries = list
          .map((s) => loadedDraft[s.id])
          .filter((item) => item && item.qty > 0);
        if (validEntries.length > 0) {
          const restored: Record<string, DraftOrderItem> = {};
          validEntries.forEach((item) => {
            restored[item.serviceId] = item;
          });
          setSelectedItems(restored);
          saveOrderDraft(restored);
        } else {
          setSelectedItems((prev) => {
            const kept: Record<string, DraftOrderItem> = {};
            Object.values(prev).forEach((item) => {
              if (list.some((s) => s.id === item.serviceId)) {
                kept[item.serviceId] = item;
              }
            });
            return kept;
          });
          clearOrderDraft();
        }
      });
    supabase
      .from("customers")
      .select("id, name, phone")
      .eq("laundry_id", laundryId)
      .order("name")
      .then(({ data }) => {
        setPelangganTersimpan(
          (data as { id: string; name: string; phone: string }[]) ?? []
        );
      });
    supabase
      .from("orders")
      .select("*, customers(name, phone), order_items(*)")
      .eq("laundry_id", laundryId)
      .order("created_at", { ascending: false })
      .limit(30)
      .then(({ data }) => {
        const list = (data as Order[]) ?? [];
        setAntrean(list.filter((o) => o.status !== "diambil").slice(0, 5));
      });
    const ymd = tanggalKode(hariIni());
    supabase
      .from("orders")
      .select("order_number")
      .eq("laundry_id", laundryId)
      .like("order_number", `${identity.code}-${ymd}-%`)
      .then(({ data }) => {
        const nums = ((data as { order_number: string }[]) ?? []).map(
          (r) => r.order_number
        );
        setPreviewNomor(
          formatNomorNota(
            ymd,
            nextSequenceFromNumbers(nums, ymd, identity.code),
            identity.code
          )
        );
      });
  }, [auth.profile, identity.code, sukses]);

  const layananUtamaByCat = useMemo(() => {
    return MAIN_KILOAN_CATEGORIES.map((catId) => ({
      meta: CATEGORY_MAP[catId],
      variants: services.filter((s) => s.category === catId),
    })).filter((g) => g.variants.length > 0);
  }, [services]);

  const layananLainnya = useMemo(
    () =>
      services.filter(
        (s) => !MAIN_KILOAN_CATEGORIES.includes(s.category)
      ),
    [services]
  );

  const kategoriLainnyaTersedia = useMemo(() => {
    const ids = new Set(layananLainnya.map((s) => s.category));
    return SERVICE_CATEGORIES.filter((c) => ids.has(c.id));
  }, [layananLainnya]);

  const layananLainnyaTerfilter = useMemo(() => {
    if (extraCatFilter === "semua") return layananLainnya;
    return layananLainnya.filter((s) => s.category === extraCatFilter);
  }, [layananLainnya, extraCatFilter]);

  const saranPelanggan = useMemo(() => {
    const q = nama.trim().toLowerCase();
    if (q.length < 2 || pelangganTerpilih) return [];
    const kata = q
      .split(/\s+/)
      .filter(
        (k) => k.length >= 2 && !["ibu", "bapak", "pak", "bu"].includes(k)
      );
    return pelangganTersimpan
      .filter((c) => {
        const namaTersimpan = c.name.toLowerCase();
        return (
          c.phone.includes(q) ||
          (kata.length > 0 && kata.every((k) => namaTersimpan.includes(k)))
        );
      })
      .slice(0, 6);
  }, [nama, pelangganTersimpan, pelangganTerpilih]);

  const items = useMemo(() => {
    return services.flatMap((svc) => {
      const entry = selectedItems[svc.id];
      if (!entry || entry.qty <= 0) return [];
      const unitPrice =
        entry.customPrice !== undefined ? entry.customPrice : svc.price;
      const calc = hitungTagihanItem(entry.qty, unitPrice, svc.min_qty);
      return [
        {
          service_id: svc.id,
          service_name: svc.name,
          category: svc.category,
          duration_label: svc.duration_label,
          duration_days: svc.duration_days,
          min_qty: svc.min_qty,
          unit: svc.unit,
          qty: calc.actualQty,
          billedQty: calc.billedQty,
          isMinimumApplied: calc.isMinimumApplied,
          price: unitPrice,
          subtotal: calc.subtotal,
        },
      ];
    });
  }, [services, selectedItems]);

  const total = items.reduce((s, i) => s + i.subtotal, 0);
  const uangBayar = parseInt(uangBayarInput.replace(/\D/g, ""), 10) || 0;
  const kembalian = uangBayar >= total ? uangBayar - total : 0;
  const kurangBayar =
    uangBayar > 0 && uangBayar < total ? total - uangBayar : 0;

  function handleUangBayarChange(rawValue: string) {
    const digitsOnly = rawValue.replace(/\D/g, "");
    setUangBayarInput(digitsOnly);
    const amount = parseInt(digitsOnly, 10) || 0;
    if (total > 0 && amount >= total) {
      setBayar("lunas");
    } else if (amount > 0 && amount < total) {
      setBayar("belum_lunas");
    }
  }

  function applyNominalCepat(amount: number) {
    if (amount <= 0) {
      setUangBayarInput("");
      setBayar("belum_lunas");
      return;
    }
    setUangBayarInput(String(amount));
    if (total > 0 && amount >= total) {
      setBayar("lunas");
    } else {
      setBayar("belum_lunas");
    }
  }

  // Estimasi selesai otomatis mengikuti durasi terlama dari layanan terpilih,
  // kecuali kasir sudah mengubah tanggalnya secara manual.
  const durasiTerlama = items.reduce(
    (max, i) => Math.max(max, i.duration_days),
    0
  );
  useEffect(() => {
    if (estimasiManual || durasiTerlama <= 0) return;
    setEstimasi(tambahHari(hariIni(), durasiTerlama));
  }, [durasiTerlama, estimasiManual]);

  function persistItems(next: Record<string, DraftOrderItem>) {
    const draft: Record<string, DraftOrderItem> = {};
    Object.values(next).forEach((item) => {
      if (item.qty > 0) draft[item.serviceId] = item;
    });
    if (Object.keys(draft).length > 0) {
      saveOrderDraft(draft);
    } else {
      clearOrderDraft();
    }
  }

  /**
   * Memilih/mengubah satu layanan tanpa menghapus layanan lain di nota yang sama.
   * Khusus kiloan: memilih varian durasi lain dalam kategori yang sama
   * menggantikan varian lama di kategori itu saja, qty-nya dipertahankan.
   */
  function selectService(
    svc: NormalizedService,
    nextQty?: number,
    nextCustomPrice?: number
  ) {
    setSelectedItems((prev) => {
      const next: Record<string, DraftOrderItem> = { ...prev };
      const existing = prev[svc.id];
      let carriedQty: number | undefined;

      if (MAIN_KILOAN_CATEGORIES.includes(svc.category)) {
        Object.values(prev).forEach((item) => {
          if (item.serviceId === svc.id) return;
          const other = services.find((s) => s.id === item.serviceId);
          if (other && other.category === svc.category) {
            carriedQty = item.qty;
            delete next[item.serviceId];
          }
        });
      }

      let qty = 0;
      if (nextQty !== undefined) {
        qty = Math.max(0, Math.round(nextQty * 100) / 100);
      } else if (existing) {
        qty = existing.qty;
      } else if (carriedQty !== undefined) {
        qty = carriedQty;
      }

      next[svc.id] = {
        serviceId: svc.id,
        qty,
        customPrice:
          nextCustomPrice !== undefined
            ? nextCustomPrice
            : existing?.customPrice,
      };
      persistItems(next);
      return next;
    });
  }

  function stepSingleService(svc: NormalizedService, delta: number) {
    const cur = selectedItems[svc.id]?.qty ?? 0;
    const nextQty = Math.max(0, Math.round((cur + delta) * 100) / 100);
    selectService(svc, nextQty, selectedItems[svc.id]?.customPrice);
  }

  async function simpan(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !auth.profile) return;
    if (items.length === 0) {
      setError("Pilih minimal satu layanan dengan jumlah lebih dari 0.");
      return;
    }
    setLoading(true);
    setError("");
    const laundryId = auth.profile.laundry_id;
    const { data: customer, error: custError } = await supabase
      .from("customers")
      .upsert(
        { laundry_id: laundryId, name: nama.trim(), phone: phone.trim() },
        { onConflict: "laundry_id,phone" }
      )
      .select()
      .single();
    if (custError || !customer) {
      setLoading(false);
      setError("Gagal menyimpan pelanggan: " + (custError?.message ?? ""));
      return;
    }
    const ymd = tanggalKode(hariIni());
    const prefix = identity.code;

    async function ambilNomorBerikutnya(offset: number): Promise<string> {
      if (offset === 0) {
        const { data: rpcNomor, error: rpcErr } = await supabase!.rpc(
          "generate_order_number",
          { p_laundry_id: laundryId, p_ymd: ymd, p_prefix: prefix }
        );
        if (!rpcErr && typeof rpcNomor === "string" && rpcNomor.trim()) {
          return rpcNomor.trim();
        }
        if (prefix === "RR46") {
          const { data: rrNomor, error: rrErr } = await supabase!.rpc(
            "generate_rr46_order_number",
            { p_laundry_id: laundryId, p_ymd: ymd }
          );
          if (!rrErr && typeof rrNomor === "string" && rrNomor.trim()) {
            return rrNomor.trim();
          }
        }
      }
      const { data: existingRows } = await supabase!
        .from("orders")
        .select("order_number")
        .eq("laundry_id", laundryId)
        .like("order_number", `${prefix}-${ymd}-%`);
      const nums = ((existingRows as { order_number: string }[]) ?? []).map(
        (r) => r.order_number
      );
      const seq = nextSequenceFromNumbers(nums, ymd, prefix) + offset;
      return formatNomorNota(ymd, seq, prefix);
    }

    type InsertedOrder = {
      id: string;
      order_number: string;
      public_token: string;
      created_at: string;
    };
    let order: InsertedOrder | null = null;
    let lastOrderError: { code?: string; message?: string } | null = null;

    for (let attempt = 0; attempt < 8; attempt++) {
      const candidateNumber = await ambilNomorBerikutnya(attempt);
      const baseOrderPayload = {
        laundry_id: laundryId,
        customer_id: customer.id,
        order_number: candidateNumber,
        status: "diterima",
        payment_status: bayar,
        total,
        estimated_done: estimasi || null,
        notes: catatan.trim(),
        created_by: auth.profile.id,
      };

      let { data: insertedOrder, error: orderError } = await supabase
        .from("orders")
        .insert({
          ...baseOrderPayload,
          paid_amount: uangBayar,
        })
        .select()
        .single();

      // Fallback aman bila kolom paid_amount belum dimigrasi di Supabase
      if (
        orderError &&
        (orderError.code === "42703" ||
          orderError.code === "PGRST204" ||
          orderError.message.toLowerCase().includes("paid_amount"))
      ) {
        const retry = await supabase
          .from("orders")
          .insert(baseOrderPayload)
          .select()
          .single();
        insertedOrder = retry.data;
        orderError = retry.error;
      }

      if (!orderError && insertedOrder) {
        order = insertedOrder as InsertedOrder;
        break;
      }

      lastOrderError = orderError;
      // Ulangi otomatis jika bentrok nomor urut akibat transaksi bersamaan
      if (orderError?.code !== "23505") {
        break;
      }
    }

    if (!order) {
      setLoading(false);
      setError("Gagal menyimpan order: " + (lastOrderError?.message ?? ""));
      return;
    }
    const { error: itemError } = await supabase.from("order_items").insert(
      items.map((i) => ({
        laundry_id: laundryId,
        order_id: order.id,
        service_id: i.service_id,
        service_name: i.service_name,
        unit: i.unit,
        qty: i.qty,
        price: i.price,
        subtotal: i.subtotal,
      }))
    );
    setLoading(false);
    if (itemError) {
      setError("Order tersimpan, tapi rincian gagal: " + itemError.message);
      return;
    }
    const cleanPhone = phone.trim();
    const cleanName = nama.trim();
    const cleanNotes = catatan.trim();
    saveThermalMeta({
      token: order.public_token,
      orderNumber: order.order_number,
      customerPhone: cleanPhone,
      paidAmount: uangBayar,
      cashierName: auth.profile.name,
    });
    clearOrderDraft();
    setSukses({
      orderNumber: order.order_number,
      token: order.public_token,
      total,
      paidAmount: uangBayar,
      paymentStatus: bayar,
      estimatedDone: estimasi,
      customerName: cleanName,
      customerPhone: cleanPhone,
      notes: cleanNotes,
      items: items.map((i) => ({
        service_name: i.service_name,
        unit: i.unit,
        qty: i.qty,
        price: i.price,
        subtotal: i.subtotal,
      })),
      createdAt: order.created_at,
    });
    setPrintFeedback(null);
  }

  async function handleCetakNota() {
    if (!sukses) return;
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
        orderNumber: sukses.orderNumber,
        createdAt: sukses.createdAt,
        customerName: sukses.customerName,
        customerPhone: sukses.customerPhone,
        items: sukses.items,
        total: sukses.total,
        paidAmount: sukses.paidAmount,
        paymentStatus: sukses.paymentStatus,
        orderStatus: "diterima",
        estimatedDone: sukses.estimatedDone || null,
        cashierName: auth.profile?.name || "Kasir",
        notes: sukses.notes,
      },
      {
        onBrowserPrint: () => window.print(),
      }
    );
    setPrintingThermal(false);

    if (res.status === "browser_opened") {
      return;
    }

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

    setPrintFeedback({
      tone: "info",
      text: res.message,
    });
  }

  const cashierNameResolved = auth.profile?.name || "Kasir";
  const suksesWaPayload = useMemo<NotaImagePayload | null>(() => {
    if (!sukses) return null;
    return {
      laundryName: identity.name,
      laundryCode: identity.code,
      laundryLogoUrl: identity.logo_url,
      laundryAddress: identity.address,
      laundryPhone: identity.phone,
      laundryContact: identity.contact_info,
      orderNumber: sukses.orderNumber,
      createdAt: sukses.createdAt,
      customerName: sukses.customerName,
      customerPhone: sukses.customerPhone,
      items: sukses.items,
      total: sukses.total,
      paidAmount: sukses.paidAmount,
      paymentStatus: sukses.paymentStatus,
      orderStatus: "diterima",
      estimatedDone: sukses.estimatedDone || null,
      cashierName: cashierNameResolved,
      notes: sukses.notes,
    };
  }, [
    sukses,
    identity.name,
    identity.code,
    identity.logo_url,
    identity.address,
    identity.phone,
    identity.contact_info,
    cashierNameResolved,
  ]);

  useEffect(() => {
    if (!suksesWaPayload) {
      setPreGeneratedWaImage(null);
      return;
    }
    let cancelled = false;
    generateNotaImage(suksesWaPayload)
      .then((img) => {
        if (!cancelled) setPreGeneratedWaImage(img);
      })
      .catch(() => {
        if (!cancelled) setPreGeneratedWaImage(null);
      });
    return () => {
      cancelled = true;
    };
  }, [suksesWaPayload]);

  async function handleKirimWaGambar() {
    if (!suksesWaPayload) return;
    setSharingWa(true);
    setWaInlineNotice(null);
    const res = await shareNotaImageDirect(
      suksesWaPayload,
      preGeneratedWaImage
    );
    setPreGeneratedWaImage(res.image);
    setSharingWa(false);

    if (res.status === "shared") {
      setWaInlineNotice({ tone: "info", text: res.message });
      return;
    }
    if (res.status === "cancelled") {
      setWaInlineNotice({ tone: "warn", text: res.message });
      return;
    }
    // Jika Web Share file tidak didukung / perlu ketukan modal, buka modal pratinjau + fallback unduh & wa.me
    setWaModalInitNotice({
      tone: res.status === "error" ? "err" : "warn",
      text: res.message,
    });
    setShowWaModal(true);
  }

  const notaPesan = sukses
    ? buildWaNotaMessage({
        laundryName: identity.name,
        laundryAddress: identity.address,
        laundryPhone: identity.phone,
        laundryContact: identity.contact_info,
        customerName: sukses.customerName,
        orderNumber: sukses.orderNumber,
        createdAt: sukses.createdAt,
        items: sukses.items,
        total: sukses.total,
        paymentStatus: sukses.paymentStatus,
        estimatedDone: sukses.estimatedDone,
        notaUrl: `${typeof window !== "undefined" ? window.location.origin : ""}/nota/${sukses.token}`,
      })
    : "";

  const itemNonKiloanTerpilih = services.filter(
    (s) =>
      !MAIN_KILOAN_CATEGORIES.includes(s.category) && selectedItems[s.id]
  );

  return (
    <Shell auth={auth} fullBleed>
      <section className="st-pos-hero no-print">
        <div className="st-pos-hero-inner">
          <div className="st-pos-hero-copy">
            <h1 className="st-pos-h1">
              Meja Kasir <span>{identity.name}</span> — Input Order Cepat
            </h1>
            <p className="st-pos-subtitle">
              Pilih kategori &amp; durasi layanan, atur berat atau jumlah item
              (minimum berat dihitung otomatis), lalu simpan &amp; kirim nota
              via WhatsApp.
            </p>
          </div>
          <span className="st-pos-date tabular-nums">{tanggal(hariIni())}</span>
        </div>
      </section>

      <main className="st-pos-workspace no-print">
        <div className="st-pos-container">
          <form id="pos-order" className="st-pos-split" onSubmit={simpan}>
            <div className="st-pos-left">
              {/* Data Pelanggan */}
              <article className="st-pos-panel st-pos-customer-grid">
                <label
                  className="st-field"
                  htmlFor="nama"
                  style={{ position: "relative" }}
                >
                  <span className="st-field-label">
                    Nama Pelanggan
                    {pelangganTerpilih && (
                      <span style={{ color: "#0e9f6e", fontWeight: 700 }}>
                        {" "}· pelanggan lama, nomor terisi otomatis
                      </span>
                    )}
                  </span>
                  <input
                    id="nama"
                    type="text"
                    placeholder="Ketik nama, pelanggan lama muncul sendiri"
                    value={nama}
                    autoComplete="off"
                    onChange={(e) => {
                      setNama(e.target.value);
                      setPelangganTerpilih(false);
                      setSaranTerbuka(true);
                    }}
                    onFocus={() => setSaranTerbuka(true)}
                    onBlur={() =>
                      window.setTimeout(() => setSaranTerbuka(false), 200)
                    }
                    className="st-input"
                    required
                  />
                  {saranTerbuka && saranPelanggan.length > 0 && (
                    <div
                      style={{
                        position: "absolute",
                        top: "100%",
                        left: 0,
                        right: 0,
                        zIndex: 30,
                        marginTop: 4,
                        background: "#fff",
                        border: "1px solid #d7e3ee",
                        borderRadius: 12,
                        boxShadow: "0 12px 28px rgba(10,40,70,.16)",
                        overflow: "hidden",
                      }}
                    >
                      {saranPelanggan.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setNama(c.name);
                            setPhone(c.phone);
                            setPelangganTerpilih(true);
                            setSaranTerbuka(false);
                          }}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: 12,
                            width: "100%",
                            padding: "10px 14px",
                            background: "transparent",
                            border: "none",
                            borderBottom: "1px solid #eef3f8",
                            cursor: "pointer",
                            textAlign: "left",
                            font: "inherit",
                          }}
                        >
                          <span style={{ fontWeight: 600 }}>{c.name}</span>
                          <span style={{ color: "#5b7186" }}>{c.phone}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </label>

                <label className="st-field" htmlFor="phone">
                  <span className="st-field-label">Nomor WhatsApp</span>
                  <input
                    id="phone"
                    type="tel"
                    inputMode="numeric"
                    placeholder="08xxxxxxxxxx"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="st-input st-input-mono"
                    required
                  />
                </label>
              </article>

              {/* Layanan Kiloan Terstruktur (Cuci Komplit, Cuci Lipat, Cuci Setrika) */}
              <div className="st-services-group">
                <div className="st-section-head">
                  <div>
                    <h2 className="st-section-h2">
                      Pilih <span>Layanan Kiloan</span>
                    </h2>
                    <span className="st-section-hint">
                      Pilih durasi tiap kategori — minimum berat diterapkan
                      otomatis
                    </span>
                  </div>
                  <Link href="/pengaturan" className="st-section-hint">
                    Atur harga →
                  </Link>
                </div>

                {services.length === 0 && (
                  <div className="st-pos-panel">
                    <p className="st-section-hint" style={{ margin: 0 }}>
                      Belum ada layanan aktif. Tambahkan paket layanan di{" "}
                      <Link href="/pengaturan">Pengaturan</Link>.
                    </p>
                  </div>
                )}

                {layananUtamaByCat.length > 0 && (
                  <>
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        overflowX: "auto",
                        paddingBottom: 4,
                        scrollbarWidth: "none",
                      }}
                    >
                      {layananUtamaByCat.map(({ meta, variants }) => {
                        const aktif =
                          (kategoriUtamaAktif ?? layananUtamaByCat[0].meta.id) ===
                          meta.id;
                        const adaTerpilih = variants.some(
                          (v) => (selectedItems[v.id]?.qty ?? 0) > 0
                        );
                        return (
                          <button
                            key={meta.id}
                            type="button"
                            onClick={() => setKategoriUtamaAktif(meta.id)}
                            style={{
                              flex: "0 0 auto",
                              borderRadius: 999,
                              padding: "8px 16px",
                              fontSize: 13,
                              fontWeight: 700,
                              border: aktif
                                ? "2px solid #0b3d91"
                                : "1px solid #cbd5e1",
                              background: aktif ? "#0b3d91" : "#ffffff",
                              color: aktif ? "#ffffff" : "#0f172a",
                              cursor: "pointer",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {meta.label}
                            {adaTerpilih ? " ✓" : ""}
                          </button>
                        );
                      })}
                    </div>
                    <div className="st-services-grid st-services-grid-single">
                      {layananUtamaByCat
                        .filter(
                          ({ meta }) =>
                            meta.id ===
                            (kategoriUtamaAktif ??
                              layananUtamaByCat[0].meta.id)
                        )
                        .map(({ meta, variants }) => {
                      const selectedVariant = variants.find(
                        (v) => selectedItems[v.id]
                      );
                      const isCardSelected = Boolean(selectedVariant);
                      const activeId = selectedVariant?.id ?? null;
                      const activeVariant = selectedVariant ?? variants[0];
                      const activeQty =
                        selectedItems[activeVariant.id]?.qty ?? 0;
                      const unitPrice =
                        selectedItems[activeVariant.id]?.customPrice ??
                        activeVariant.price;
                      const calc = hitungTagihanItem(
                        activeQty,
                        unitPrice,
                        activeVariant.min_qty
                      );
                      const unitLabel = formatUnitLabel(activeVariant.unit);
                      const labelCounts = new Map<string, number>();
                      variants.forEach((x) => {
                        labelCounts.set(
                          x.duration_label,
                          (labelCounts.get(x.duration_label) ?? 0) + 1
                        );
                      });

                      return (
                        <article
                          className={
                            isCardSelected
                              ? "st-service-card is-selected"
                              : "st-service-card"
                          }
                          key={meta.id}
                          onClick={() => {
                            if (!isCardSelected) {
                              selectService(activeVariant);
                            }
                          }}
                        >
                          <div>
                            <div className="st-service-photo-wrap">
                              <img
                                src={meta.photo}
                                alt={meta.label}
                                className="st-service-photo"
                              />
                              <span className="st-service-cat-pill">
                                {meta.label}
                              </span>
                            </div>

                            <div className="st-service-body">
                              <div className="st-service-price-row">
                                <h3 className="st-service-title">
                                  {meta.label}
                                </h3>
                                {activeVariant.min_qty > 0 && (
                                  <span
                                    className={
                                      activeVariant.min_qty > 1
                                        ? "st-badge-tag st-badge-warn"
                                        : "st-badge-tag"
                                    }
                                  >
                                    Min. {activeVariant.min_qty} {unitLabel}
                                  </span>
                                )}
                              </div>

                              {/* Pilihan Durasi */}
                              <div
                                className="st-duration-pills"
                                role="radiogroup"
                                aria-label={`Pilih durasi ${meta.label}`}
                              >
                                {variants.map((v) => {
                                  const isSelected = v.id === activeId;
                                  const pillLabel =
                                    (labelCounts.get(v.duration_label) ?? 0) > 1
                                      ? v.name
                                      : v.duration_label;
                                  return (
                                    <button
                                      key={v.id}
                                      type="button"
                                      role="radio"
                                      aria-checked={isSelected}
                                      className={
                                        isSelected
                                          ? "st-duration-pill active"
                                          : "st-duration-pill"
                                      }
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        selectService(v);
                                      }}
                                    >
                                      <span className="st-duration-pill-top">
                                        <span>{pillLabel}</span>
                                        {isSelected && (
                                          <span
                                            className="st-duration-active-dot"
                                            aria-hidden="true"
                                          />
                                        )}
                                      </span>
                                      <span className="st-duration-pill-price tabular-nums">
                                        {rupiah(v.price)}/{formatUnitLabel(v.unit)}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>

                          <div
                            className="st-service-controls"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="st-qty-stepper-row">
                              <button
                                type="button"
                                onClick={() =>
                                  stepSingleService(activeVariant, -0.5)
                                }
                                aria-label={`Kurangi ${activeVariant.name}`}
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
                                <input
                                  type="number"
                                  min={0}
                                  step={0.5}
                                  value={activeQty || ""}
                                  placeholder="0"
                                  onFocus={() => {
                                    if (!isCardSelected) {
                                      selectService(activeVariant);
                                    }
                                  }}
                                  onChange={(e) =>
                                    selectService(
                                      activeVariant,
                                      parseFloat(e.target.value) || 0
                                    )
                                  }
                                  aria-label={`Berat ${activeVariant.name}`}
                                  className="st-qty-input tabular-nums"
                                />
                                <span className="st-qty-unit">{unitLabel}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  stepSingleService(activeVariant, 0.5)
                                }
                                aria-label={`Tambah ${activeVariant.name}`}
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

                            {calc.isMinimumApplied && (
                              <div className="st-min-notice tabular-nums">
                                <span>
                                  Dihitung min. {calc.billedQty} {unitLabel}
                                </span>
                                <span>{rupiah(calc.subtotal)}</span>
                              </div>
                            )}
                          </div>
                        </article>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* Layanan Tambahan / Non-Kiloan (Ringkas & Tidak Memenuhi Halaman) */}
              {layananLainnya.length > 0 && (
                <article className="st-pos-panel st-services-group">
                  <div className="st-section-head">
                    <div>
                      <h2 className="st-section-h2" style={{ fontSize: 17 }}>
                        Layanan <span>Non-Kiloan &amp; Khusus</span>
                      </h2>
                      <span className="st-section-hint">
                        Sepatu, karpet, tas, bed cover, boneka &amp; lainnya
                        (harga per item fleksibel)
                      </span>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="st-btn-outline"
                        style={{ minHeight: 38, padding: "6px 12px" }}
                        onClick={() => setShowExtraPicker((v) => !v)}
                      >
                        <span
                          className="material-symbols-outlined"
                          style={{ fontSize: 18 }}
                          aria-hidden="true"
                        >
                          {showExtraPicker ? "expand_less" : "add_circle"}
                        </span>
                        <span>
                          {showExtraPicker
                            ? "Tutup Pilihan"
                            : "Pilih Layanan Lain"}
                        </span>
                      </button>
                      <Link
                        href="/katalog"
                        className="st-btn-soft"
                        style={{
                          width: "auto",
                          minHeight: 38,
                          padding: "6px 12px",
                        }}
                      >
                        <span>Buka Katalog</span>
                      </Link>
                    </div>
                  </div>

                  {/* Layanan non-kiloan yang sedang aktif dipilih */}
                  {itemNonKiloanTerpilih.length > 0 && (
                    <div className="st-extra-list">
                      {itemNonKiloanTerpilih.map((s) => {
                        const qtyVal = selectedItems[s.id]?.qty ?? 0;
                        const unitPrice =
                          selectedItems[s.id]?.customPrice ?? s.price;
                        const calc = hitungTagihanItem(
                          qtyVal,
                          unitPrice,
                          s.min_qty
                        );
                        const unitLabel = formatUnitLabel(s.unit);
                        const step = s.unit === "m2" ? 0.5 : 1;

                        return (
                          <div className="st-extra-row is-selected" key={s.id}>
                            <div style={{ minWidth: 160 }}>
                              <div className="st-nota-item-name">{s.name}</div>
                              <div className="st-service-price tabular-nums">
                                Subtotal: {rupiah(calc.subtotal)}
                              </div>
                            </div>

                            <div className="st-extra-controls">
                              <label
                                className="st-price-inline"
                                title={`Harga per ${unitLabel}`}
                              >
                                <span className="st-section-hint">Rp</span>
                                <input
                                  type="number"
                                  min={0}
                                  step={500}
                                  value={unitPrice}
                                  onChange={(e) =>
                                    selectService(
                                      s,
                                      qtyVal,
                                      Math.max(0, Number(e.target.value) || 0)
                                    )
                                  }
                                  aria-label={`Harga per ${unitLabel} ${s.name}`}
                                  className="st-price-input tabular-nums"
                                />
                                <span className="st-section-hint">
                                  /{unitLabel}
                                </span>
                              </label>

                              <button
                                type="button"
                                onClick={() => stepSingleService(s, -step)}
                                aria-label={`Kurangi ${s.name}`}
                                className="st-qty-btn-minus"
                              >
                                <span
                                  className="material-symbols-outlined"
                                  aria-hidden="true"
                                >
                                  remove
                                </span>
                              </button>
                              <div
                                className="st-qty-input-wrap"
                                style={{ width: 92, flex: "none" }}
                              >
                                <input
                                  type="number"
                                  min={0}
                                  step={step}
                                  value={qtyVal || ""}
                                  placeholder="0"
                                  onChange={(e) =>
                                    selectService(
                                      s,
                                      parseFloat(e.target.value) || 0,
                                      unitPrice
                                    )
                                  }
                                  aria-label={`Jumlah ${s.name}`}
                                  className="st-qty-input tabular-nums"
                                />
                                <span className="st-qty-unit">{unitLabel}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => stepSingleService(s, step)}
                                aria-label={`Tambah ${s.name}`}
                                className="st-qty-btn-plus-soft"
                              >
                                <span
                                  className="material-symbols-outlined"
                                  aria-hidden="true"
                                >
                                  add
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Picker ringkas saat dibuka */}
                  {showExtraPicker && (
                    <div
                      style={{
                        borderTop: "1px solid var(--st-surface-dim)",
                        paddingTop: 12,
                        display: "flex",
                        flexDirection: "column",
                        gap: 12,
                      }}
                    >
                      <div className="st-chip-row">
                        <button
                          type="button"
                          className={
                            extraCatFilter === "semua"
                              ? "st-chip active"
                              : "st-chip"
                          }
                          onClick={() => setExtraCatFilter("semua")}
                        >
                          Semua
                        </button>
                        {kategoriLainnyaTersedia.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            className={
                              extraCatFilter === cat.id
                                ? "st-chip active"
                                : "st-chip"
                            }
                            onClick={() => setExtraCatFilter(cat.id)}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>

                      <div className="st-extra-list">
                        {layananLainnyaTerfilter.map((s) => {
                          const isRowSelected = Boolean(selectedItems[s.id]);
                          const qtyVal = selectedItems[s.id]?.qty ?? 0;
                          const unitLabel = formatUnitLabel(s.unit);
                          const step = s.unit === "m2" ? 0.5 : 1;
                          return (
                            <div
                              className={
                                isRowSelected
                                  ? "st-extra-row is-selected"
                                  : "st-extra-row"
                              }
                              key={s.id}
                              style={{ cursor: "pointer" }}
                              onClick={() => {
                                if (!isRowSelected) {
                                  selectService(s, step);
                                }
                              }}
                            >
                              <div>
                                <div className="st-nota-item-name">
                                  {s.name}{" "}
                                  <span className="st-badge-tag">
                                    {s.duration_label}
                                  </span>
                                </div>
                                <div className="st-service-price tabular-nums">
                                  {rupiah(s.price)} / {unitLabel}
                                </div>
                              </div>
                              <div
                                className="st-extra-controls"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => stepSingleService(s, -step)}
                                  aria-label={`Kurangi ${s.name}`}
                                  className="st-qty-btn-minus"
                                >
                                  <span
                                    className="material-symbols-outlined"
                                    aria-hidden="true"
                                  >
                                    remove
                                  </span>
                                </button>
                                <span className="st-extra-qty tabular-nums">
                                  {qtyVal} {unitLabel}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => stepSingleService(s, step)}
                                  aria-label={`Tambah ${s.name}`}
                                  className="st-qty-btn-plus-soft"
                                >
                                  <span
                                    className="material-symbols-outlined"
                                    aria-hidden="true"
                                  >
                                    add
                                  </span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </article>
              )}

              {/* Estimasi Selesai, Status Pembayaran & Catatan */}
              <article
                className="st-pos-panel"
                style={{ display: "flex", flexDirection: "column", gap: 14 }}
              >
                <div className="st-pos-customer-grid">
                  <label className="st-field" htmlFor="estimasi">
                    <span className="st-field-label">Perkiraan selesai</span>
                    <input
                      id="estimasi"
                      type="date"
                      value={estimasi}
                      onChange={(e) => {
                        setEstimasiManual(true);
                        setEstimasi(e.target.value);
                      }}
                      className="st-input"
                    />
                  </label>

                  <label className="st-field" htmlFor="bayar">
                    <span className="st-field-label">Status pembayaran</span>
                    <select
                      id="bayar"
                      value={bayar}
                      onChange={(e) => {
                        const nextStatus = e.target.value as PaymentStatus;
                        setBayar(nextStatus);
                        if (nextStatus === "lunas" && uangBayar < total && total > 0) {
                          setUangBayarInput(String(total));
                        } else if (nextStatus === "belum_lunas" && uangBayar >= total) {
                          setUangBayarInput("");
                        }
                      }}
                      className="st-input"
                    >
                      <option value="belum_lunas">Belum lunas</option>
                      <option value="lunas">Lunas</option>
                    </select>
                  </label>
                </div>

                {/* Uang Bayar & Kembalian Otomatis */}
                <div className="st-pos-customer-grid" style={{ alignItems: "end" }}>
                  <label className="st-field" htmlFor="uang-bayar">
                    <span className="st-field-label">Uang Bayar (Rp)</span>
                    <input
                      id="uang-bayar"
                      type="text"
                      inputMode="numeric"
                      placeholder="Contoh: 50000"
                      value={uangBayarInput}
                      onChange={(e) => handleUangBayarChange(e.target.value)}
                      className="st-input st-input-mono"
                    />
                  </label>

                  <div
                    className={
                      kurangBayar > 0
                        ? "st-cash-change-box is-short"
                        : "st-cash-change-box"
                    }
                    aria-live="polite"
                  >
                    <span className="st-cash-change-label">
                      {kurangBayar > 0 ? "Kurang Bayar" : "Kembalian"}
                    </span>
                    <span className="st-cash-change-value tabular-nums">
                      {kurangBayar > 0 ? rupiah(kurangBayar) : rupiah(kembalian)}
                    </span>
                  </div>
                </div>

                <div className="st-cash-quick-row">
                  {total > 0 && (
                    <button
                      type="button"
                      className="st-cash-quick-btn"
                      onClick={() => applyNominalCepat(total)}
                    >
                      Uang Pas ({rupiah(total)})
                    </button>
                  )}
                  {[20000, 50000, 100000].map((nominal) => (
                    <button
                      key={nominal}
                      type="button"
                      className="st-cash-quick-btn"
                      onClick={() => applyNominalCepat(nominal)}
                    >
                      {rupiah(nominal)}
                    </button>
                  ))}
                  {uangBayar > 0 && (
                    <button
                      type="button"
                      className="st-cash-quick-btn"
                      onClick={() => applyNominalCepat(0)}
                    >
                      Reset
                    </button>
                  )}
                </div>

                <label className="st-field" htmlFor="catatan">
                  <span className="st-field-label">
                    Catatan order (opsional)
                  </span>
                  <input
                    id="catatan"
                    type="text"
                    placeholder="Misal: pisahkan baju putih, parfum lavender..."
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    className="st-input"
                  />
                </label>
              </article>
            </div>

            {/* Panel Nota Digital Otomatis */}
            <aside id="nota-live" className="st-nota-card">
              <div className="st-nota-head">
                <div className="st-nota-top">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <LaundryLogo
                      src={identity.logo_url}
                      alt={identity.name}
                      size={28}
                    />
                    <span className="st-nota-eyebrow">{identity.name}</span>
                  </div>
                  <span className="st-nota-code tabular-nums">
                    {sukses ? sukses.orderNumber : previewNomor}
                  </span>
                </div>
                <div className="st-nota-total-row">
                  <span className="st-nota-total-label">Total Tagihan</span>
                  <span className="st-nota-total-amount tabular-nums">
                    {rupiah(total)}
                  </span>
                </div>
                <span className="st-nota-cust">
                  {tanggal(hariIni())} · {nama || "Pelanggan Umum"} •{" "}
                  {phone || "-"}
                </span>
              </div>

              <div className="st-nota-body">
                <div className="st-nota-items">
                  {items.length === 0 ? (
                    <p
                      className="st-section-hint"
                      style={{ margin: 0, padding: "8px 0" }}
                    >
                      Belum ada layanan dipilih.
                    </p>
                  ) : (
                    items.map((i) => {
                      const unitLabel = formatUnitLabel(i.unit);
                      return (
                        <div className="st-nota-item" key={i.service_id}>
                          <div>
                            <div className="st-nota-item-name">
                              {i.service_name}
                            </div>
                            <div className="st-nota-item-meta tabular-nums">
                              {i.qty} {unitLabel} × {rupiah(i.price)}
                            </div>
                            {i.isMinimumApplied && (
                              <div className="st-nota-item-min tabular-nums">
                                Dihitung min. {i.billedQty} {unitLabel}
                              </div>
                            )}
                          </div>
                          <span className="st-nota-item-sub tabular-nums">
                            {rupiah(i.subtotal)}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>

                <div
                  style={{
                    borderTop: "1px dashed var(--st-outline-variant)",
                    paddingTop: 10,
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  <div className="st-extra-row" style={{ fontSize: 13 }}>
                    <span className="st-section-hint">Bayar</span>
                    <strong className="tabular-nums">
                      {rupiah(sukses ? sukses.paidAmount : uangBayar)}
                    </strong>
                  </div>
                  <div className="st-extra-row" style={{ fontSize: 13 }}>
                    <span className="st-section-hint">Kembalian</span>
                    <strong
                      className="tabular-nums"
                      style={{ color: "#166534" }}
                    >
                      {rupiah(
                        sukses
                          ? Math.max(0, sukses.paidAmount - sukses.total)
                          : kembalian
                      )}
                    </strong>
                  </div>
                </div>

                <div className="st-nota-link-box">
                  <span className="st-nota-link-url">
                    {sukses
                      ? `/nota/${sukses.token}`
                      : "nota/... (dibuat saat disimpan)"}
                  </span>
                  <span className="st-nota-link-tag">Link Kode Acak</span>
                </div>

                {error && (
                  <div className="st-feedback-err" role="alert">
                    <span
                      className="material-symbols-outlined"
                      style={{ fontSize: 18, flexShrink: 0 }}
                      aria-hidden="true"
                    >
                      error
                    </span>
                    <span>{error}</span>
                  </div>
                )}

                <div className="st-nota-actions">
                  {!sukses ? (
                    <button
                      type="submit"
                      className="st-btn-primary"
                      disabled={loading}
                    >
                      <span
                        className="material-symbols-outlined"
                        style={{ fontSize: 18 }}
                        aria-hidden="true"
                      >
                        cloud_upload
                      </span>
                      <span>
                        {loading
                          ? "Menyimpan..."
                          : "Simpan ke Supabase & Buat Nota"}
                      </span>
                    </button>
                  ) : (
                    <>
                      <div className="st-feedback-ok">
                        <span
                          className="material-symbols-outlined"
                          style={{ fontSize: 18, flexShrink: 0 }}
                          aria-hidden="true"
                        >
                          check_circle
                        </span>
                        <span>Order {sukses.orderNumber} tersimpan.</span>
                      </div>
                      <div className="st-nota-actions-row">
                        <button
                          type="button"
                          className="st-btn-wa"
                          disabled={sharingWa}
                          onClick={handleKirimWaGambar}
                        >
                          <span
                            className="material-symbols-outlined"
                            style={{ fontSize: 18 }}
                            aria-hidden="true"
                          >
                            share
                          </span>
                          <span>
                            {sharingWa ? "Menyiapkan..." : "Kirim WA"}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="st-btn-primary"
                          disabled={printingThermal}
                          onClick={() => handleCetakNota()}
                        >
                          <span
                            className="material-symbols-outlined"
                            style={{ fontSize: 18 }}
                            aria-hidden="true"
                          >
                            bluetooth_connected
                          </span>
                          <span>
                            {printingThermal ? "Mengirim..." : "Cetak Nota"}
                          </span>
                        </button>
                      </div>
                      <div className="st-nota-actions-row">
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
                        <Link
                          className="st-btn-outline"
                          href={`/nota/${sukses.token}`}
                        >
                          <span
                            className="material-symbols-outlined"
                            style={{ fontSize: 18 }}
                            aria-hidden="true"
                          >
                            receipt_long
                          </span>
                          <span>Buka Nota</span>
                        </Link>
                      </div>
                      {waInlineNotice && (
                        <div
                          className={
                            waInlineNotice.tone === "info"
                              ? "st-feedback-ok"
                              : "st-feedback-err"
                          }
                          role={waInlineNotice.tone === "info" ? "status" : "alert"}
                          style={{
                            flexDirection: "column",
                            alignItems: "flex-start",
                            gap: 8,
                          }}
                        >
                          <span>{waInlineNotice.text}</span>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                            <button
                              type="button"
                              className="st-btn-outline"
                              style={{
                                minHeight: 34,
                                padding: "4px 10px",
                                fontSize: 12,
                                background: "#fff",
                              }}
                              onClick={() => {
                                setWaModalInitNotice(null);
                                setShowWaModal(true);
                              }}
                            >
                              Pratinjau / Unduh / Kirim WA
                            </button>
                          </div>
                        </div>
                      )}
                      {printFeedback && (
                        <div
                          className={
                            printFeedback.tone === "info"
                              ? "st-feedback-ok"
                              : "st-feedback-err"
                          }
                          role={printFeedback.tone === "info" ? "status" : "alert"}
                          style={{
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
                                Pasang RawBT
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
                      <button
                        type="button"
                        className="st-btn-soft"
                        onClick={() => {
                          setSukses(null);
                          setShowWaModal(false);
                          setPreGeneratedWaImage(null);
                          setWaInlineNotice(null);
                          setWaModalInitNotice(null);
                          setPrintFeedback(null);
                          setNama("");
                          setPelangganTerpilih(false);
                          setPhone("");
                          setSelectedItems({});
                          clearOrderDraft();
                          setCatatan("");
                          setBayar("belum_lunas");
                          setUangBayarInput("");
                          setEstimasiManual(false);
                          setEstimasi(tambahHari(hariIni(), 2));
                        }}
                      >
                        Input Order Lain
                      </button>
                    </>
                  )}
                </div>
              </div>
            </aside>
          </form>

          {/* Antrean Status Cucian */}
          <section id="antrean-status" className="st-queue-section">
            <div className="st-section-head">
              <div>
                <h2 className="st-section-h2">
                  Antrean <span>Status Cucian</span>
                </h2>
                <p className="st-section-hint" style={{ margin: "4px 0 0" }}>
                  Ubah status cucian (Proses, Selesai, Diambil) dan kabari
                  pelanggan lewat WhatsApp.
                </p>
              </div>
              <button
                type="button"
                className="st-btn-outline"
                onClick={() => router.push("/order")}
              >
                Lihat Semua Status Cucian
              </button>
            </div>

            {/* Tabel untuk Desktop/Tablet */}
            <div className="st-table-card st-desktop-only">
              <table className="st-table">
                <thead>
                  <tr>
                    <th scope="col">Kode Nota</th>
                    <th scope="col">Pelanggan</th>
                    <th scope="col">Total</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="st-th-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {antrean.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <span className="st-td-code tabular-nums">
                          {o.order_number}
                        </span>
                      </td>
                      <td>
                        <span className="st-td-name">
                          {o.customers?.name ?? "-"}
                        </span>
                      </td>
                      <td>
                        <span className="st-td-total tabular-nums">
                          {rupiah(Number(o.total))}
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
                      <td className="st-td-right">
                        <a
                          className="st-btn-wa-sm"
                          href={linkWa(
                            o.customers?.phone ?? "",
                            buildWaNotaMessage({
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
                              notaUrl: `${typeof window !== "undefined" ? window.location.origin : ""}/nota/${o.public_token}`,
                            })
                          )}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <span
                            className="material-symbols-outlined"
                            style={{ fontSize: 16 }}
                            aria-hidden="true"
                          >
                            chat
                          </span>
                          <span>Kabari WA</span>
                        </a>
                      </td>
                    </tr>
                  ))}
                  {antrean.length === 0 && (
                    <tr>
                      <td colSpan={5} className="st-section-hint">
                        Belum ada antrean cucian.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Kartu Mobile khusus layar kecil */}
            <div className="st-mobile-cards">
              {antrean.length === 0 && (
                <div className="st-pos-panel">
                  <p className="st-section-hint" style={{ margin: 0 }}>
                    Belum ada antrean cucian.
                  </p>
                </div>
              )}
              {antrean.map((o) => (
                <article className="st-pos-panel" key={o.id}>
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
                      <div className="st-td-name">
                        {o.customers?.name ?? "-"}
                      </div>
                    </div>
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
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginTop: 12,
                      paddingTop: 10,
                      borderTop: "1px solid var(--st-surface-dim)",
                    }}
                  >
                    <span className="st-td-total tabular-nums">
                      {rupiah(Number(o.total))}
                    </span>
                    <a
                      className="st-btn-wa-sm"
                      href={linkWa(
                        o.customers?.phone ?? "",
                        buildWaNotaMessage({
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
                          notaUrl: `${typeof window !== "undefined" ? window.location.origin : ""}/nota/${o.public_token}`,
                        })
                      )}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <span
                        className="material-symbols-outlined"
                        style={{ fontSize: 16 }}
                        aria-hidden="true"
                      >
                        chat
                      </span>
                      <span>Kabari WA</span>
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      </main>

      {/* Mobile Floating Order Summary Bar */}
      <div className="st-mobile-summary-bar no-print">
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11, opacity: 0.85 }}>
            {items.length} layanan dipilih
          </div>
          <div
            className="tabular-nums"
            style={{ fontSize: 18, fontWeight: 700, fontFamily: "var(--st-font-display)" }}
          >
            {rupiah(total)}
          </div>
        </div>
        <a
          href="#nota-live"
          className="st-btn-primary"
          style={{ width: "auto", minHeight: 40, padding: "8px 14px" }}
        >
          <span>{sukses ? "Lihat Nota" : "Ringkasan & Simpan"}</span>
        </a>
      </div>
      {/* Struk Cetak Thermal (58mm/80mm, hanya tampil saat print setelah order tersimpan) */}
      {sukses && (
        <ThermalReceipt
          className="st-thermal-print-only"
          laundryName={identity.name}
          laundryCode={identity.code}
          laundryTagline={identity.tagline}
          laundryAddress={identity.address}
          laundryPhone={identity.phone}
          laundryContact={identity.contact_info}
          laundryLogoUrl={identity.logo_url}
          createdAt={sukses.createdAt}
          orderNumber={sukses.orderNumber}
          customerName={sukses.customerName}
          customerPhone={sukses.customerPhone}
          items={sukses.items}
          total={sukses.total}
          paidAmount={sukses.paidAmount}
          paymentStatus={sukses.paymentStatus}
          cashierName={auth.profile?.name}
          notes={sukses.notes}
        />
      )}
      {suksesWaPayload && (
        <WaNotaImageModal
          open={showWaModal}
          onClose={() => setShowWaModal(false)}
          payload={suksesWaPayload}
          initialImage={preGeneratedWaImage}
          initialNotice={waModalInitNotice}
          legacyWaText={notaPesan}
        />
      )}
    </Shell>
  );
}
