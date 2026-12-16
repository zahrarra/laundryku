const THERMAL_CACHE_KEY = "laundry_thermal_meta_v1";
const MAX_CACHED_ENTRIES = 60;

export interface ThermalOrderMeta {
  token: string;
  orderNumber?: string;
  customerPhone?: string;
  paidAmount?: number;
  cashierName?: string;
}

export function saveThermalMeta(meta: ThermalOrderMeta): void {
  if (typeof window === "undefined" || !meta.token) return;
  try {
    const raw = window.localStorage.getItem(THERMAL_CACHE_KEY);
    const list: ThermalOrderMeta[] = raw ? JSON.parse(raw) : [];
    const filtered = Array.isArray(list)
      ? list.filter((item) => item?.token !== meta.token)
      : [];
    filtered.unshift(meta);
    window.localStorage.setItem(
      THERMAL_CACHE_KEY,
      JSON.stringify(filtered.slice(0, MAX_CACHED_ENTRIES))
    );
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export function loadThermalMeta(token: string): ThermalOrderMeta | null {
  if (typeof window === "undefined" || !token) return null;
  try {
    const raw = window.localStorage.getItem(THERMAL_CACHE_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return null;
    return (
      list.find((item: ThermalOrderMeta) => item?.token === token) ?? null
    );
  } catch {
    return null;
  }
}
