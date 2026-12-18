import { DEFAULT_LAUNDRY_CONFIG, normalizeLaundryCode } from "./config";
import { hariIni, rupiah, tanggal, tanggalWaktu } from "./format";
import type { OrderItem, PaymentStatus } from "./types";
import { formatUnitLabel } from "./pricing";

function safePrefix(prefix?: string | null): string {
  const clean = normalizeLaundryCode(prefix);
  return clean.length >= 2 ? clean : DEFAULT_LAUNDRY_CONFIG.code;
}

/** Mengubah tanggal YYYY-MM-DD menjadi YYYYMMDD untuk kode nota. */
export function tanggalKode(isoDate: string = hariIni()): string {
  return (isoDate || hariIni()).replace(/-/g, "").slice(0, 8);
}

/** Mengambil nomor urut harian dari nomor nota {KODE}-YYYYMMDD-XXX. */
export function parseUrutanNota(
  orderNumber: string,
  ymd: string,
  prefix: string = DEFAULT_LAUNDRY_CONFIG.code
): number {
  const kode = safePrefix(prefix);
  const match = new RegExp(`^${kode}-${ymd}-(\\d+)$`).exec(
    (orderNumber || "").trim().toUpperCase()
  );
  if (!match) return 0;
  const num = parseInt(match[1], 10);
  return Number.isNaN(num) ? 0 : num;
}

/** Membentuk nomor nota {KODE}-YYYYMMDD-XXX (minimal 3 digit, mulai 001). */
export function formatNomorNota(
  ymd: string,
  seq: number,
  prefix: string = DEFAULT_LAUNDRY_CONFIG.code
): string {
  const kode = safePrefix(prefix);
  const safeSeq = Math.max(1, Math.floor(seq));
  return `${kode}-${ymd}-${String(safeSeq).padStart(3, "0")}`;
}

/** Menentukan nomor urut berikutnya berdasarkan daftar nomor nota hari tersebut. */
export function nextSequenceFromNumbers(
  orderNumbers: string[],
  ymd: string,
  prefix: string = DEFAULT_LAUNDRY_CONFIG.code
): number {
  let maxSeq = 0;
  for (const num of orderNumbers) {
    const seq = parseUrutanNota(num, ymd, prefix);
    if (seq > maxSeq) maxSeq = seq;
  }
  return maxSeq + 1;
}

export interface WaNotaParams {
  laundryName?: string;
  laundryAddress?: string;
  laundryPhone?: string;
  laundryContact?: string;
  customerName: string;
  orderNumber: string;
  createdAt?: string | null;
  items?: Pick<
    OrderItem,
    "service_name" | "qty" | "unit" | "price" | "subtotal"
  >[];
  total: number;
  paymentStatus: PaymentStatus;
  estimatedDone?: string | null;
  notaUrl?: string;
}

export function buildWaNotaMessage(params: WaNotaParams): string {
  const brandName = (params.laundryName || "").trim() || DEFAULT_LAUNDRY_CONFIG.name;
  const tanggalTransaksi = params.createdAt
    ? tanggalWaktu(params.createdAt)
    : tanggal(hariIni());
  const rincianLines = (params.items ?? []).map((i) => {
    const unitLabel = formatUnitLabel(i.unit);
    return `- ${i.service_name} (${i.qty} ${unitLabel} × ${rupiah(Number(i.price))}) = ${rupiah(Number(i.subtotal))}`;
  });

  const lines = [`*${brandName}*`, `Nota Digital Transaksi`];

  if (params.laundryAddress?.trim()) {
    lines.push(params.laundryAddress.trim());
  }
  const kontakParts = [
    params.laundryPhone?.trim() ? `WA ${params.laundryPhone.trim()}` : "",
    params.laundryContact?.trim() || "",
  ].filter(Boolean);
  if (kontakParts.length > 0) {
    lines.push(kontakParts.join(" · "));
  }

  lines.push(
    ``,
    `Nomor Nota: ${params.orderNumber}`,
    `Tanggal: ${tanggalTransaksi}`,
    `Pelanggan: ${params.customerName || "Pelanggan"}`
  );

  if (rincianLines.length > 0) {
    lines.push(``, `Rincian Layanan:`, ...rincianLines);
  }

  lines.push(
    ``,
    `Total: ${rupiah(Number(params.total))} (${params.paymentStatus === "lunas" ? "Lunas" : "Belum lunas"})`,
    `Perkiraan selesai: ${tanggal(params.estimatedDone)}`
  );

  return lines.join("\n");
}

export function buildWaSelesaiMessage(params: {
  laundryName?: string;
  customerName: string;
  orderNumber: string;
  createdAt?: string | null;
  total: number;
  paymentStatus: PaymentStatus;
  notaUrl?: string;
}): string {
  const brandName = (params.laundryName || "").trim() || DEFAULT_LAUNDRY_CONFIG.name;
  const tanggalTransaksi = params.createdAt
    ? tanggalWaktu(params.createdAt)
    : tanggal(hariIni());
  return [
    `*${brandName}*`,
    `Halo ${params.customerName || "Pelanggan"}, cucian Anda sudah selesai dan bisa diambil.`,
    ``,
    `Nomor Nota: ${params.orderNumber}`,
    `Tanggal Transaksi: ${tanggalTransaksi}`,
    `Total: ${rupiah(Number(params.total))} (${params.paymentStatus === "lunas" ? "Lunas" : "Belum lunas, dibayar saat pengambilan"})`,
    `Terima kasih.`,
  ].join("\n");
}
