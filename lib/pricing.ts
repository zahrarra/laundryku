import type { Service, ServiceCategory, ServiceUnit } from "./types";

export interface CategoryMeta {
  id: ServiceCategory;
  label: string;
  group: "utama" | "lainnya";
  icon: string;
  defaultUnit: ServiceUnit;
  photo: string;
  description: string;
}

export const SERVICE_CATEGORIES: CategoryMeta[] = [
  {
    id: "cuci_komplit",
    label: "Cuci Komplit",
    group: "utama",
    icon: "local_laundry_service",
    defaultUnit: "kg",
    photo: "/images/service-cuci-komplit.jpg",
    description: "Cuci bersih, kering, setrika rapi & wangi siap pakai.",
  },
  {
    id: "cuci_lipat",
    label: "Cuci Lipat",
    group: "utama",
    icon: "checkroom",
    defaultUnit: "kg",
    photo: "/images/service-dry-clean.jpg",
    description: "Cuci bersih, kering & lipat rapi tanpa setrika.",
  },
  {
    id: "cuci_setrika",
    label: "Setrika",
    group: "utama",
    icon: "iron",
    defaultUnit: "kg",
    photo: "/images/service-setrika-uap.jpg",
    description: "Cuci & setrika uap halus dengan tarif per kg tersendiri.",
  },
];

export const MAIN_KILOAN_CATEGORIES: ServiceCategory[] = [
  "cuci_komplit",
  "cuci_lipat",
  "cuci_setrika",
];

export const CATEGORY_MAP: Record<ServiceCategory, CategoryMeta> =
  Object.fromEntries(SERVICE_CATEGORIES.map((c) => [c.id, c])) as Record<
    ServiceCategory,
    CategoryMeta
  >;

/** Slug kategori dari nama yang ditulis kasir, mis. "Cuci Kering" -> "cuci_kering". */
export function slugKategori(nama: string): string {
  return (nama || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** Label tampil kategori: bawaan dari peta, custom dari slug-nya. */
export function labelKategori(id: string): string {
  if (CATEGORY_MAP[id]) return CATEGORY_MAP[id].label;
  return (id || "")
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Meta kategori; custom memakai foto/ikon bawaan kiloan. */
export function metaKategori(id: string): CategoryMeta {
  return (
    CATEGORY_MAP[id] ?? {
      id,
      label: labelKategori(id),
      group: "utama",
      icon: "local_laundry_service",
      defaultUnit: "kg",
      photo: "/images/service-cuci-komplit.jpg",
      description: "",
    }
  );
}

/** Kategori kiloan tampil: bawaan + custom dari layanan aktif satuan kg. */
export function kategoriKiloanDari(
  services: { category: string; unit: string; is_active?: boolean }[]
): CategoryMeta[] {
  const ids = [...MAIN_KILOAN_CATEGORIES];
  services.forEach((s) => {
    if (s.unit === "kg" && s.category && !ids.includes(s.category)) {
      ids.push(s.category);
    }
  });
  return ids.map(metaKategori);
}

export const UNIT_OPTIONS: { value: ServiceUnit; label: string }[] = [
  { value: "kg", label: "per kg" },
  { value: "pcs", label: "per pcs / item" },
  { value: "pasang", label: "per pasang" },
  { value: "m2", label: "per m²" },
  { value: "set", label: "per set" },
];

export interface StandardServiceTemplate {
  name: string;
  category: ServiceCategory;
  duration_label: string;
  duration_days: number;
  min_qty: number;
  unit: ServiceUnit;
  price: number;
  sort_order: number;
}

export const PAKET_LAYANAN_STANDAR: StandardServiceTemplate[] = [
  // A. Cuci Komplit
  {
    name: "Cuci Komplit · 3 Hari",
    category: "cuci_komplit",
    duration_label: "3 Hari",
    duration_days: 3,
    min_qty: 3,
    unit: "kg",
    price: 8000,
    sort_order: 1,
  },
  {
    name: "Cuci Komplit · 2 Hari",
    category: "cuci_komplit",
    duration_label: "2 Hari",
    duration_days: 2,
    min_qty: 3,
    unit: "kg",
    price: 7000,
    sort_order: 2,
  },
  {
    name: "Cuci Komplit · 1 Hari",
    category: "cuci_komplit",
    duration_label: "1 Hari",
    duration_days: 1,
    min_qty: 1,
    unit: "kg",
    price: 15000,
    sort_order: 3,
  },
  {
    name: "Cuci Komplit · Kilat",
    category: "cuci_komplit",
    duration_label: "Kilat",
    duration_days: 0,
    min_qty: 1,
    unit: "kg",
    price: 15000,
    sort_order: 4,
  },
  // B. Cuci Lipat (harga per kg tersendiri)
  {
    name: "Cuci Lipat · 3 Hari",
    category: "cuci_lipat",
    duration_label: "3 Hari",
    duration_days: 3,
    min_qty: 3,
    unit: "kg",
    price: 6000,
    sort_order: 5,
  },
  {
    name: "Cuci Lipat · 2 Hari",
    category: "cuci_lipat",
    duration_label: "2 Hari",
    duration_days: 2,
    min_qty: 3,
    unit: "kg",
    price: 5000,
    sort_order: 6,
  },
  {
    name: "Cuci Lipat · 1 Hari",
    category: "cuci_lipat",
    duration_label: "1 Hari",
    duration_days: 1,
    min_qty: 1,
    unit: "kg",
    price: 10000,
    sort_order: 7,
  },
  {
    name: "Cuci Lipat · Kilat",
    category: "cuci_lipat",
    duration_label: "Kilat",
    duration_days: 0,
    min_qty: 1,
    unit: "kg",
    price: 12000,
    sort_order: 8,
  },
  // C. Setrika (harga per kg tersendiri)
  {
    name: "Setrika · 3 Hari",
    category: "cuci_setrika",
    duration_label: "3 Hari",
    duration_days: 3,
    min_qty: 3,
    unit: "kg",
    price: 7000,
    sort_order: 9,
  },
  {
    name: "Setrika · 2 Hari",
    category: "cuci_setrika",
    duration_label: "2 Hari",
    duration_days: 2,
    min_qty: 3,
    unit: "kg",
    price: 6000,
    sort_order: 10,
  },
  {
    name: "Setrika · 1 Hari",
    category: "cuci_setrika",
    duration_label: "1 Hari",
    duration_days: 1,
    min_qty: 1,
    unit: "kg",
    price: 12000,
    sort_order: 11,
  },
  {
    name: "Setrika · Kilat",
    category: "cuci_setrika",
    duration_label: "Kilat",
    duration_days: 0,
    min_qty: 1,
    unit: "kg",
    price: 14000,
    sort_order: 12,
  },
  // D. Layanan Laundry Lainnya (non-kiloan)
];

export interface NormalizedService extends Service {
  category: ServiceCategory;
  duration_label: string;
  duration_days: number;
  min_qty: number;
}

export function inferCategory(name: string, unit: string): ServiceCategory {
  const lower = (name || "").toLowerCase();
  if (lower.includes("lipat")) return "cuci_lipat";
  if (lower.includes("setrika")) return "cuci_setrika";
  return "cuci_komplit";
}

export function inferDurationLabel(name: string): string {
  const lower = (name || "").toLowerCase();
  const jam = lower.match(/(\d+)\s*jam/);
  if (jam) return `${jam[1]} Jam`;
  const hari = lower.match(/(\d+)\s*hari/);
  if (hari) return `${hari[1]} Hari`;
  if (lower.includes("kilat") || lower.includes("express")) return "Kilat";
  return "Reguler";
}

export function inferDurationDays(label: string): number {
  const lower = (label || "").toLowerCase();
  if (lower.includes("jam")) return 0;
  const hari = lower.match(/(\d+)\s*hari/);
  if (hari) return Number(hari[1]);
  if (lower.includes("kilat") || lower.includes("express")) return 0;
  return 2;
}

export function normalizeService(raw: Service): NormalizedService {
  const category =
    raw.category && raw.category.trim()
      ? raw.category.trim()
      : inferCategory(raw.name, raw.unit);
  const duration_label =
    raw.duration_label && raw.duration_label.trim()
      ? raw.duration_label.trim()
      : inferDurationLabel(raw.name);
  const teksDurasi = `${duration_label} ${raw.name || ""}`.toLowerCase();
  const duration_days = teksDurasi.includes("jam")
    ? 0
    : /\d+\s*hari/.test(teksDurasi)
      ? inferDurationDays(teksDurasi)
      : typeof raw.duration_days === "number" && !Number.isNaN(raw.duration_days)
        ? raw.duration_days
        : inferDurationDays(duration_label);
  const min_qty =
    typeof raw.min_qty === "number" && !Number.isNaN(raw.min_qty)
      ? Math.max(0, Number(raw.min_qty))
      : duration_label === "3 Hari" || duration_label === "2 Hari"
        ? 3
        : 1;

  return {
    ...raw,
    name: raw.name.replace(/^Cuci Setrika\b/, "Setrika"),
    price: Number(raw.price) || 0,
    category,
    duration_label,
    duration_days,
    min_qty,
  };
}

export interface TagihanItemResult {
  actualQty: number;
  billedQty: number;
  isMinimumApplied: boolean;
  subtotal: number;
}

/**
 * Menghitung harga item dengan aturan minimum berat/jumlah.
 * Contoh: 1 kg layanan 3 Hari (Rp8.000/kg, min 3 kg) -> billedQty = 3, subtotal = Rp24.000.
 */
export function hitungTagihanItem(
  qty: number,
  price: number,
  minQty: number = 1
): TagihanItemResult {
  const cleanQty = Math.max(0, Math.round((Number(qty) || 0) * 100) / 100);
  if (cleanQty <= 0) {
    return {
      actualQty: 0,
      billedQty: 0,
      isMinimumApplied: false,
      subtotal: 0,
    };
  }
  const cleanMin = Math.max(0, Number(minQty) || 0);
  const billedQty = cleanMin > 0 ? Math.max(cleanQty, cleanMin) : cleanQty;
  const isMinimumApplied = cleanMin > 0 && cleanQty < cleanMin;
  const subtotal = Math.round(billedQty * (Number(price) || 0));

  return {
    actualQty: cleanQty,
    billedQty,
    isMinimumApplied,
    subtotal,
  };
}

export function formatUnitLabel(unit: string): string {
  if (unit === "m2") return "m²";
  return unit;
}

export interface DraftOrderItem {
  serviceId: string;
  qty: number;
  customPrice?: number;
}

const DRAFT_STORAGE_KEY = "laundryku_order_draft_v1";

export function loadOrderDraft(): Record<string, DraftOrderItem> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, DraftOrderItem>;
  } catch {
    return {};
  }
}

export function saveOrderDraft(draft: Record<string, DraftOrderItem>): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Abaikan jika storage penuh atau diblokir
  }
}

export function clearOrderDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Abaikan
  }
}
