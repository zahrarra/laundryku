import {
  buildEscPosReceipt,
  type ThermalReceiptPayload,
} from "./escpos";
import {
  loadPrinterSettings,
  savePrinterSettings,
  type PrinterSettings,
  type SavedBlePrinter,
} from "./printer";

export const RAWBT_PLAYSTORE_URL =
  "https://play.google.com/store/apps/details?id=ru.a402d.rawbtprinter";

const COMMON_PRINTER_SERVICE_UUIDS = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "0000ae30-0000-1000-8000-00805f9b34fb",
  "0000fee7-0000-1000-8000-00805f9b34fb",
];

interface BleCharacteristicProperties {
  write?: boolean;
  writeWithoutResponse?: boolean;
}

interface BleRemoteGattCharacteristic {
  uuid: string;
  properties: BleCharacteristicProperties;
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue?: (value: BufferSource) => Promise<void>;
}

interface BleRemoteGattService {
  uuid: string;
  getCharacteristics: () => Promise<BleRemoteGattCharacteristic[]>;
}

interface BleRemoteGattServer {
  connected: boolean;
  connect: () => Promise<BleRemoteGattServer>;
  disconnect: () => void;
  getPrimaryServices: () => Promise<BleRemoteGattService[]>;
}

interface BleDevice {
  id: string;
  name?: string;
  gatt?: BleRemoteGattServer;
}

interface BleNavigator extends Navigator {
  bluetooth?: {
    requestDevice: (options: {
      acceptAllDevices?: boolean;
      filters?: Array<{ namePrefix?: string; services?: string[] }>;
      optionalServices?: string[];
    }) => Promise<BleDevice>;
    getDevices?: () => Promise<BleDevice[]>;
  };
}

interface ActiveBleSession {
  device: BleDevice;
  characteristic: BleRemoteGattCharacteristic;
  serviceUuid: string;
}

const activeBleSessions = new Map<string, ActiveBleSession>();

export function isAndroidBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android/i.test(navigator.userAgent);
}

export function isWebBluetoothSupported(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  const nav = navigator as BleNavigator;
  return Boolean(window.isSecureContext && nav.bluetooth);
}

export function getBleConnectionState(deviceId: string): boolean {
  const session = activeBleSessions.get(deviceId);
  return Boolean(session?.device?.gatt?.connected);
}

async function resolveWritableCharacteristic(
  device: BleDevice
): Promise<ActiveBleSession> {
  if (!device.gatt) {
    throw new Error("Perangkat Bluetooth tidak mendukung GATT (kemungkinan Bluetooth Classic SPP).");
  }
  const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
  const services = await server.getPrimaryServices();

  let fallbackSession: ActiveBleSession | null = null;
  for (const svc of services) {
    const chars = await svc.getCharacteristics();
    for (const ch of chars) {
      if (ch.properties.write || ch.properties.writeWithoutResponse) {
        const session: ActiveBleSession = {
          device,
          characteristic: ch,
          serviceUuid: svc.uuid,
        };
        if (COMMON_PRINTER_SERVICE_UUIDS.includes(svc.uuid.toLowerCase())) {
          return session;
        }
        if (!fallbackSession) fallbackSession = session;
      }
    }
  }
  if (!fallbackSession) {
    throw new Error(
      "Printer ini tidak memiliki karakteristik tulis BLE (kemungkinan hanya mendukung Bluetooth Classic SPP — gunakan metode RawBT)."
    );
  }
  return fallbackSession;
}

export async function scanAndConnectBlePrinter(): Promise<{
  ok: boolean;
  printer?: SavedBlePrinter;
  message: string;
}> {
  if (!isWebBluetoothSupported()) {
    return {
      ok: false,
      message:
        "Web Bluetooth tidak didukung di browser atau halaman ini (wajib Google Chrome Android pada alamat HTTPS).",
    };
  }
  const nav = navigator as BleNavigator;
  try {
    const device = await nav.bluetooth!.requestDevice({
      acceptAllDevices: true,
      optionalServices: COMMON_PRINTER_SERVICE_UUIDS,
    });
    const session = await resolveWritableCharacteristic(device);
    activeBleSessions.set(device.id, session);

    const savedPrinter: SavedBlePrinter = {
      id: device.id,
      name: (device.name || "").trim() || "Printer Thermal BLE",
      serviceUuid: session.serviceUuid,
      characteristicUuid: session.characteristic.uuid,
      addedAt: new Date().toISOString(),
    };

    const current = loadPrinterSettings();
    const others = current.savedBlePrinters.filter((p) => p.id !== savedPrinter.id);
    const nextSettings: PrinterSettings = {
      ...current,
      savedBlePrinters: [savedPrinter, ...others],
      defaultBlePrinterId: current.defaultBlePrinterId || savedPrinter.id,
    };
    savePrinterSettings(nextSettings);

    return {
      ok: true,
      printer: savedPrinter,
      message: `Terhubung ke "${savedPrinter.name}" (BLE).`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes("cancel")) {
      return {
        ok: false,
        message: "Pencarian printer Bluetooth dibatalkan.",
      };
    }
    return {
      ok: false,
      message: `Gagal menghubungkan printer BLE: ${msg}`,
    };
  }
}

export async function reconnectBlePrinter(deviceId: string): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!isWebBluetoothSupported()) {
    return {
      ok: false,
      message: "Web Bluetooth hanya berjalan di Chrome Android melalui HTTPS.",
    };
  }
  const existing = activeBleSessions.get(deviceId);
  if (existing?.device.gatt?.connected) {
    return {
      ok: true,
      message: `Printer "${existing.device.name || "BLE"}" sudah terhubung.`,
    };
  }

  const nav = navigator as BleNavigator;
  if (!nav.bluetooth?.getDevices) {
    return {
      ok: false,
      message:
        "Browser belum mendukung hubungkan ulang otomatis. Klik 'Cari & Hubungkan Printer BLE' di Pengaturan Printer.",
    };
  }

  try {
    const devices = await nav.bluetooth.getDevices();
    const target = devices.find((d) => d.id === deviceId);
    if (!target) {
      return {
        ok: false,
        message:
          "Sesi printer BLE tidak ditemukan oleh browser. Hubungkan ulang melalui Pengaturan Printer.",
      };
    }
    const session = await resolveWritableCharacteristic(target);
    activeBleSessions.set(target.id, session);
    return {
      ok: true,
      message: `Berhasil terhubung kembali ke "${target.name || "Printer BLE"}".`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: `Gagal menghubungkan ulang printer BLE: ${msg}`,
    };
  }
}

async function writeChunkedBle(
  characteristic: BleRemoteGattCharacteristic,
  bytes: Uint8Array
): Promise<void> {
  const chunkSize = 96;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.slice(offset, offset + chunkSize);
    if (characteristic.properties.writeWithoutResponse && characteristic.writeValueWithoutResponse) {
      await characteristic.writeValueWithoutResponse(chunk);
    } else if (characteristic.writeValueWithResponse) {
      await characteristic.writeValueWithResponse(chunk);
    } else if (characteristic.writeValue) {
      await characteristic.writeValue(chunk);
    } else {
      throw new Error("Karakteristik printer tidak menyediakan fungsi tulis.");
    }
    if (offset + chunkSize < bytes.length) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
}

export interface ThermalPrintResult {
  status:
    | "dispatched"
    | "ble_sent"
    | "browser_opened"
    | "rawbt_missing"
    | "not_android"
    | "ble_error"
    | "error";
  message: string;
  logoSkippedForSize?: boolean;
}

function triggerRawBtUri(base64Data: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || typeof document === "undefined") {
      resolve(false);
      return;
    }
    let switched = false;
    let settled = false;

    const cleanup = () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("pagehide", onPageHide);
    };

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(ok);
    };

    const onVisibility = () => {
      if (document.hidden) {
        switched = true;
        finish(true);
      }
    };
    const onBlur = () => {
      switched = true;
      finish(true);
    };
    const onPageHide = () => {
      switched = true;
      finish(true);
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("pagehide", onPageHide);

    const anchor = document.createElement("a");
    anchor.href = `rawbt:base64,${base64Data}`;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    try {
      anchor.click();
    } finally {
      document.body.removeChild(anchor);
    }

    setTimeout(() => {
      finish(switched || document.hidden);
    }, 1800);
  });
}

export async function executeThermalPrint(
  payload: ThermalReceiptPayload,
  options?: {
    overrideSettings?: PrinterSettings;
    onBrowserPrint?: () => void;
  }
): Promise<ThermalPrintResult> {
  const settings = options?.overrideSettings ?? loadPrinterSettings();

  if (settings.method === "browser") {
    if (options?.onBrowserPrint) {
      options.onBrowserPrint();
    } else if (typeof window !== "undefined") {
      window.print();
    }
    return {
      status: "browser_opened",
      message: "Dialog cetak browser dibuka.",
    };
  }

  let built;
  try {
    built = await buildEscPosReceipt(payload, {
      paperWidth: settings.paperWidth,
      showLogo: settings.showLogo,
    });
  } catch (err) {
    return {
      status: "error",
      message:
        "Gagal menyiapkan format ESC/POS: " +
        (err instanceof Error ? err.message : String(err)),
    };
  }

  if (settings.method === "rawbt") {
    if (!isAndroidBrowser()) {
      return {
        status: "not_android",
        message:
          "RawBT hanya berjalan di HP Android melalui browser Chrome. Gunakan tombol Cetak Browser di perangkat ini.",
        logoSkippedForSize: built.logoSkippedForSize,
      };
    }

    const opened = await triggerRawBtUri(built.base64);
    if (!opened) {
      return {
        status: "rawbt_missing",
        message:
          "Aplikasi RawBT tidak merespons atau belum terpasang di HP Anda. Pasang RawBT terlebih dahulu atau gunakan Cetak Browser.",
        logoSkippedForSize: built.logoSkippedForSize,
      };
    }

    return {
      status: "dispatched",
      message: built.logoSkippedForSize
        ? "Data nota (tanpa logo karena ukuran besar) telah dikirim ke RawBT. Periksa kertas struk pada printer Anda."
        : "Data nota telah dikirim ke aplikasi RawBT. Periksa kertas struk pada printer Anda; pastikan printer Bluetooth aktif di RawBT.",
      logoSkippedForSize: built.logoSkippedForSize,
    };
  }

  // Jalur Web Bluetooth (BLE)
  if (!isWebBluetoothSupported()) {
    return {
      status: "ble_error",
      message:
        "Web Bluetooth tidak tersedia. Pastikan memakai Google Chrome Android melalui HTTPS atau ganti metode cetak ke RawBT / Cetak Browser.",
    };
  }

  const targetId =
    settings.defaultBlePrinterId || settings.savedBlePrinters[0]?.id || "";
  if (!targetId) {
    return {
      status: "ble_error",
      message:
        "Belum ada printer BLE yang dipilih. Buka Pengaturan Printer untuk menghubungkan printer BLE, atau gunakan RawBT / Cetak Browser.",
    };
  }

  let session = activeBleSessions.get(targetId);
  if (!session || !session.device.gatt?.connected) {
    const recon = await reconnectBlePrinter(targetId);
    if (!recon.ok) {
      return {
        status: "ble_error",
        message: recon.message,
      };
    }
    session = activeBleSessions.get(targetId);
  }

  if (!session) {
    return {
      status: "ble_error",
      message:
        "Printer BLE belum terhubung. Buka Pengaturan Printer untuk menghubungkan ulang.",
    };
  }

  try {
    await writeChunkedBle(session.characteristic, built.bytes);
    return {
      status: "ble_sent",
      message: `Data nota telah dikirim ke printer BLE "${session.device.name || "Thermal BLE"}". Periksa hasil cetak pada printer.`,
      logoSkippedForSize: built.logoSkippedForSize,
    };
  } catch (err) {
    activeBleSessions.delete(targetId);
    return {
      status: "ble_error",
      message:
        "Gagal mengirim data ke printer BLE: " +
        (err instanceof Error ? err.message : String(err)),
    };
  }
}
