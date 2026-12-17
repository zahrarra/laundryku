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
  {
    id: "sepatu",
    label: "Laundry Sepatu",
    group: "lainnya",
    icon: "steps",
    defaultUnit: "pasang",
    photo: "/images/service-dry-clean.jpg",
    description: "Deep clean sepatu kanvas, kulit, sneakers, dan suede.",
  },
  {
    id: "karpet",
    label: "Laundry Karpet",
    group: "lainnya",
    icon: "texture",
    defaultUnit: "m2",
    photo: "/images/service-cuci-komplit.jpg",
    description: "Cuci karpet rumah, kantor, atau sajadah hitung per m²/unit.",
  },
  {
    id: "tas",
    label: "Laundry Tas",
    group: "lainnya",
    icon: "backpack",
    defaultUnit: "pcs",
    photo: "/images/service-dry-clean.jpg",
    description: "Pembersihan tas ransel, tas kerja, koper, dan tas sekolah.",
  },
  {
    id: "bed_cover",
    label: "Laundry Bed Cover",
    group: "lainnya",
    icon: "bed",
    defaultUnit: "pcs",
    photo: "/images/service-cuci-komplit.jpg",
    description: "Cuci bed cover, selimut, sprei besar, dan quilt.",
  },
  {
    id: "boneka",
    label: "Laundry Boneka",
    group: "lainnya",
    icon: "toys",
    defaultUnit: "pcs",
    photo: "/images/service-setrika-uap.jpg",
    description: "Cuci higienis boneka kecil hingga jumbo dengan pengeringan lembut.",
  },
  {
    id: "lainnya",
    label: "Layanan Lainnya",
    group: "lainnya",
    icon: "dry_cleaning",
    defaultUnit: "pcs",
    photo: "/images/service-dry-clean.jpg",
    description: "Gorden, jas, kebaya, stroller, atau item khusus lainnya.",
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
  {
    name: "Laundry Sepatu",
    category: "sepatu",
    duration_label: "2 Hari",
    duration_days: 2,
    min_qty: 1,
    unit: "pasang",
    price: 35000,
    sort_order: 13,
  },
  {
    name: "Laundry Karpet",
    category: "karpet",
    duration_label: "3 Hari",
    duration_days: 3,
    min_qty: 1,
    unit: "m2",
    price: 20000,
    sort_order: 14,
  },
  {
    name: "Laundry Tas",
    category: "tas",
    duration_label: "2 Hari",
    duration_days: 2,
    min_qty: 1,
    unit: "pcs",
    price: 30000,
    sort_order: 15,
  },
  {
    name: "Laundry Bed Cover",
    category: "bed_cover",
    duration_label: "2 Hari",
    duration_days: 2,
    min_qty: 1,
    unit: "pcs",
    price: 25000,
    sort_order: 16,
  },
  {
    name: "Laundry Boneka",
    category: "boneka",
    duration_label: "2 Hari",
    duration_days: 2,
    min_qty: 1,
    unit: "pcs",
    price: 20000,
    sort_order: 17,
  },
];

export interface NormalizedService extends Service {
  category: ServiceCategory;
  duration_label: string;
  duration_days: number;
  min_qty: number;
}

export function inferCategory(name: string, unit: string): ServiceCategory {
  const lower = (name || "").toLowerCase();
  if (lower.includes("komplit")) return "cuci_komplit";
  if (lower.includes("lipat")) return "cuci_lipat";
  if (lower.includes("setrika")) return "cuci_setrika";
  if (lower.includes("sepatu")) return "sepatu";
  if (lower.includes("karpet")) return "karpet";
  if (lower.includes("tas")) return "tas";
  if (lower.includes("bed cover") || lower.includes("bedcover")) {
    return "bed_cover";
  }
  if (lower.includes("boneka")) return "boneka";
  if (unit === "kg") return "cuci_komplit";
  return "lainnya";
}

export function inferDurationLabel(name: string): string {
  const lower = (name || "").toLowerCase();
  if (lower.includes("3 hari")) return "3 Hari";
  if (lower.includes("2 hari")) return "2 Hari";
  if (lower.includes("1 hari")) return "1 Hari";
  if (lower.includes("kilat") || lower.includes("express")) return "Kilat";
  return "Reguler";
}

export function inferDurationDays(label: string): number {
  const lower = (label || "").toLowerCase();
  if (lower.includes("3")) return 3;
  if (lower.includes("2")) return 2;
  if (lower.includes("1")) return 1;
  if (lower.includes("kilat") || lower.includes("express")) return 0;
  return 2;
}

export function normalizeService(raw: Service): NormalizedService {
  const validCats = new Set(SERVICE_CATEGORIES.map((c) => c.id));
  const category =
    raw.category && validCats.has(raw.category)
      ? raw.category
      : inferCategory(raw.name, raw.unit);
  const duration_label =
    raw.duration_label && raw.duration_label.trim()
      ? raw.duration_label.trim()
      : inferDurationLabel(raw.name);
  const duration_days =
    typeof raw.duration_days === "number" && !Number.isNaN(raw.duration_days)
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
