import type { Laundry } from "./types";

export const DEFAULT_LAUNDRY_CONFIG = {
  name: "RR46 Laundry",
  code: "RR46",
  tagline: "Bersih, Rapi & Harga Terjangkau",
  logo_url: "",
  phone: "",
  address: "",
  contact_info: "",
} as const;

const LEGACY_PLACEHOLDER_NAMES = new Set([
  "laundry contoh (ganti di pengaturan)",
  "laundryku",
]);

export interface ResolvedLaundryIdentity {
  name: string;
  code: string;
  tagline: string;
  logo_url: string;
  phone: string;
  address: string;
  contact_info: string;
}

/**
 * Validasi kode laundry: wajib 2-10 karakter huruf/angka (otomatis huruf besar),
 * tanpa spasi atau tanda hubung agar format {KODE}-YYYYMMDD-XXX tetap konsisten.
 */
export function normalizeLaundryCode(raw: string | null | undefined): string {
  return (raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function validateLaundryCode(raw: string): string | null {
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) {
    return "Kode laundry wajib diisi (contoh: RR46).";
  }
  if (!/^[A-Z0-9]{2,10}$/.test(trimmed)) {
    return "Kode laundry harus 2–10 karakter huruf atau angka tanpa spasi/simbol (contoh: RR46).";
  }
  return null;
}

/**
 * Mengembalikan identitas laundry yang aman dan konsisten.
 * Jika migrasi belum dijalankan atau field belum diisi, otomatis memakai default RR46 Laundry.
 */
export function resolveLaundryIdentity(
  laundry?: Partial<Laundry> | null
): ResolvedLaundryIdentity {
  const rawName = (laundry?.name || "").trim();
  const useDefaultName =
    !rawName || LEGACY_PLACEHOLDER_NAMES.has(rawName.toLowerCase());
  const normalizedCode = normalizeLaundryCode(laundry?.code);

  return {
    name: useDefaultName ? DEFAULT_LAUNDRY_CONFIG.name : rawName,
    code:
      normalizedCode.length >= 2 && normalizedCode.length <= 10
        ? normalizedCode
        : DEFAULT_LAUNDRY_CONFIG.code,
    tagline:
      (laundry?.tagline || "").trim() || DEFAULT_LAUNDRY_CONFIG.tagline,
    logo_url: (laundry?.logo_url || "").trim(),
    phone: (laundry?.phone || "").trim(),
    address: (laundry?.address || "").trim(),
    contact_info: (laundry?.contact_info || "").trim(),
  };
}

const BRAND_CACHE_KEY = "laundry_public_brand_v1";

export interface CachedPublicBrand {
  name: string;
  code: string;
  logo_url: string;
}

export function saveCachedPublicBrand(
  laundry?: Partial<Laundry> | null
): void {
  if (typeof window === "undefined" || !laundry) return;
  try {
    const resolved = resolveLaundryIdentity(laundry);
    window.localStorage.setItem(
      BRAND_CACHE_KEY,
      JSON.stringify({
        name: resolved.name,
        code: resolved.code,
        logo_url: resolved.logo_url,
      } satisfies CachedPublicBrand)
    );
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export function loadCachedPublicBrand(): CachedPublicBrand {
  if (typeof window === "undefined") {
    return {
      name: DEFAULT_LAUNDRY_CONFIG.name,
      code: DEFAULT_LAUNDRY_CONFIG.code,
      logo_url: DEFAULT_LAUNDRY_CONFIG.logo_url,
    };
  }
  try {
    const raw = window.localStorage.getItem(BRAND_CACHE_KEY);
    if (!raw) {
      return {
        name: DEFAULT_LAUNDRY_CONFIG.name,
        code: DEFAULT_LAUNDRY_CONFIG.code,
        logo_url: DEFAULT_LAUNDRY_CONFIG.logo_url,
      };
    }
    const parsed = JSON.parse(raw) as Partial<CachedPublicBrand>;
    const resolved = resolveLaundryIdentity(parsed);
    return {
      name: resolved.name,
      code: resolved.code,
      logo_url: resolved.logo_url,
    };
  } catch {
    return {
      name: DEFAULT_LAUNDRY_CONFIG.name,
      code: DEFAULT_LAUNDRY_CONFIG.code,
      logo_url: DEFAULT_LAUNDRY_CONFIG.logo_url,
    };
  }
}
