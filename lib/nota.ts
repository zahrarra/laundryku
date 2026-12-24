import { DEFAULT_LAUNDRY_CONFIG, normalizeLaundryCode } from "./config";
import { hariIni, rupiah, tanggal, tanggalWaktu } from "./format";
import type { OrderItem, PaymentStatus } from "./types";
import { formatUnitLabel } from "./pricing";

function safePrefix(prefix?: string | null): string {
  const clean = normalizeLaundryCode(prefix);
  return clean.length >= 2 ? clean : DEFAULT_LAUNDRY_CONFIG.code;
}

/** Mengubah tanggal YYYY-MM-DD menjadi YYYYMMDD untuk kode nota. */
export const NOTA_WA_NOTE = [
  "Note:",
  "1. Transaksi cuci kiloan minimal 3 kg, bila kurang dari 3 kg tetap dihitung batas minimal.",
  "2. Pakaian putih/luntur dicuci satuan.",
  "3. Pengambilan barang harus disertai nota.",
  "4. Cucian yang tidak diambil lebih dari 1 bulan tanpa konfirmasi, kerusakan/kehilangan bukan tanggung jawab kami.",
  "5. Komplain berlaku 1x24 jam, lewat dari ketentuan tidak akan dilayani.",
  "6. Segala macam komplain tanpa disertai nota/bon dianggap batal.",
  "7. Penggantian laundry semua dalam bentuk cuci gratis senilai saldo yang disetujui bersama.",
];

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
  customerPhone?: string;
  orderNumber: string;
  createdAt?: string | null;
  items?: Pick<
    OrderItem,
    "service_name" | "qty" | "unit" | "price" | "subtotal"
  >[];
  total: number;
  paidAmount?: number;
  paymentStatus: PaymentStatus;
  estimatedDone?: string | null;
}

export function buildWaNotaMessage(params: WaNotaParams): string {
  const brandName = (params.laundryName || "").trim() || DEFAULT_LAUNDRY_CONFIG.name;
  const tanggalTransaksi = params.createdAt
    ? tanggalWaktu(params.createdAt)
    : tanggal(hariIni());
  const rincianLines = (params.items ?? []).map((i) => {
    const unitLabel = formatUnitLabel(i.unit);
    const qtyNum = Number(i.qty) || 0;
    const priceNum = Number(i.price) || 0;
    const subNum = Number(i.subtotal) || 0;
    const minApplied =
      priceNum > 0 && subNum > Math.round(qtyNum * priceNum);
    const billedQty = minApplied
      ? Math.round((subNum / priceNum) * 10) / 10
      : qtyNum;
    const minText = minApplied
      ? `, dihitung min. ${billedQty} ${unitLabel}`
      : "";
    return `- ${i.service_name} (${i.qty} ${unitLabel} × ${rupiah(priceNum)}${minText}) = ${rupiah(subNum)}`;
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

  lines.push(`==============================`, `Nomor Nota: ${params.orderNumber}`);
  if (params.customerPhone?.trim() && params.customerPhone.trim() !== "-") {
    lines.push(`No. Tlp: ${params.customerPhone.trim()}`);
  }
  lines.push(
    `Tanggal: ${tanggalTransaksi}`,
    `Pelanggan: ${params.customerName || "Pelanggan"}`
  );

  if (rincianLines.length > 0) {
    lines.push(``, `Rincian Layanan:`, ...rincianLines);
  }

  const totalNum = Math.max(0, Number(params.total) || 0);
  const hasPaid =
    params.paidAmount !== undefined && params.paidAmount !== null;
  const paidNum = hasPaid ? Math.max(0, Number(params.paidAmount) || 0) : 0;
  const kurangNum = Math.max(0, totalNum - paidNum);
  const kembalianNum = Math.max(0, paidNum - totalNum);

  lines.push(``, `Total: ${rupiah(totalNum)}`);
  if (hasPaid && (paidNum > 0 || params.paymentStatus === "lunas")) {
    lines.push(`Bayar: ${rupiah(paidNum)}`);
    if (kurangNum > 0) lines.push(`Kurang: ${rupiah(kurangNum)}`);
    else if (kembalianNum > 0)
      lines.push(`Kembalian: ${rupiah(kembalianNum)}`);
  } else if (params.paymentStatus !== "lunas" && totalNum > 0) {
    lines.push(`Kurang: ${rupiah(totalNum)}`);
  }
  lines.push(
    `Status: ${params.paymentStatus === "lunas" ? "Lunas" : "Belum Lunas"}`,
    `Est: ${
      params.estimatedDone
        ? `${params.estimatedDone} | ${params.createdAt ? new Date(params.createdAt).toTimeString().slice(0, 8) : "00:00:00"}`
        : "-"
    }`
  );
  lines.push(``, `Terima kasih sudah mempercayakan cucian Anda kepada kami.`, ``, `==============================`, ...NOTA_WA_NOTE);

  return lines.join("\n");
}

export function buildWaSelesaiMessage(params: {
  laundryName?: string;
  customerName: string;
  orderNumber: string;
  createdAt?: string | null;
  total: number;
  paidAmount?: number;
  paymentStatus: PaymentStatus;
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
    `Total: ${rupiah(Number(params.total))}`,
    ...(params.paidAmount !== undefined && params.paidAmount !== null
      ? [
          `Bayar: ${rupiah(Math.max(0, Number(params.paidAmount) || 0))}`,
          ...(Math.max(0, Number(params.total) - Number(params.paidAmount)) > 0
            ? [
                `Kurang: ${rupiah(Math.max(0, Number(params.total) - Number(params.paidAmount)))}`,
              ]
            : []),
        ]
      : []),
    `Status: ${params.paymentStatus === "lunas" ? "Lunas" : "Belum Lunas"}`,
    `Terima kasih sudah mempercayakan cucian Anda kepada kami.`,
  ].join("\n");
}
