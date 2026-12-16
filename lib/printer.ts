export type PrintMethod = "rawbt" | "web_bluetooth" | "browser";
export type PaperWidth = "58" | "80";

export interface SavedBlePrinter {
  id: string;
  name: string;
  serviceUuid?: string;
  characteristicUuid?: string;
  addedAt: string;
}

export interface PrinterSettings {
  method: PrintMethod;
  paperWidth: PaperWidth;
  showLogo: boolean;
  defaultBlePrinterId: string;
  savedBlePrinters: SavedBlePrinter[];
}

const PRINTER_SETTINGS_KEY = "laundry_printer_settings_v1";

export const DEFAULT_PRINTER_SETTINGS: PrinterSettings = {
  method: "rawbt",
  paperWidth: "80",
  showLogo: true,
  defaultBlePrinterId: "",
  savedBlePrinters: [],
};

export function loadPrinterSettings(): PrinterSettings {
  if (typeof window === "undefined") {
    return DEFAULT_PRINTER_SETTINGS;
  }
  try {
    const raw = window.localStorage.getItem(PRINTER_SETTINGS_KEY);
    if (!raw) return DEFAULT_PRINTER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PrinterSettings>;
    const method: PrintMethod =
      parsed.method === "rawbt" ||
      parsed.method === "web_bluetooth" ||
      parsed.method === "browser"
        ? parsed.method
        : DEFAULT_PRINTER_SETTINGS.method;
    const paperWidth: PaperWidth =
      parsed.paperWidth === "58" || parsed.paperWidth === "80"
        ? parsed.paperWidth
        : DEFAULT_PRINTER_SETTINGS.paperWidth;
    const savedBlePrinters = Array.isArray(parsed.savedBlePrinters)
      ? parsed.savedBlePrinters.filter(
          (p): p is SavedBlePrinter =>
            Boolean(p && typeof p.id === "string" && typeof p.name === "string")
        )
      : [];
    const defaultBlePrinterId =
      typeof parsed.defaultBlePrinterId === "string"
        ? parsed.defaultBlePrinterId
        : "";
    return {
      method,
      paperWidth,
      showLogo:
        typeof parsed.showLogo === "boolean"
          ? parsed.showLogo
          : DEFAULT_PRINTER_SETTINGS.showLogo,
      defaultBlePrinterId,
      savedBlePrinters,
    };
  } catch {
    return DEFAULT_PRINTER_SETTINGS;
  }
}

export function savePrinterSettings(settings: PrinterSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PRINTER_SETTINGS_KEY, JSON.stringify(settings));
    window.dispatchEvent(
      new CustomEvent<PrinterSettings>("laundry-printer-settings-updated", {
        detail: settings,
      })
    );
  } catch {
    // Abaikan jika localStorage diblokir
  }
}

export function getPrintMethodLabel(method: PrintMethod): string {
  if (method === "rawbt") return "RawBT Bluetooth (Android)";
  if (method === "web_bluetooth") return "Web Bluetooth (BLE)";
  return "Cetak Browser (window.print)";
}
