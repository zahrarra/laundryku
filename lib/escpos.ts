import { DEFAULT_LAUNDRY_CONFIG } from "./config";
import { rupiah, tanggal, tanggalJamDetik } from "./format";
import { formatUnitLabel } from "./pricing";
import type { PaperWidth } from "./printer";
import type { OrderStatus, PaymentStatus } from "./types";

export interface EscPosReceiptItem {
  service_name: string;
  unit: string;
  qty: number;
  price: number;
  subtotal: number;
}

export interface ThermalReceiptPayload {
  laundryName: string;
  laundryCode?: string;
  laundryTagline?: string;
  laundryAddress?: string;
  laundryPhone?: string;
  laundryContact?: string;
  laundryLogoUrl?: string;
  orderNumber: string;
  createdAt: string;
  customerName: string;
  customerPhone?: string;
  items: EscPosReceiptItem[];
  total: number;
  paidAmount?: number;
  paymentStatus: PaymentStatus;
  orderStatus?: OrderStatus;
  estimatedDone?: string | null;
  cashierName?: string;
  notes?: string;
}

export interface EscPosBuildResult {
  bytes: Uint8Array;
  base64: string;
  lineWidth: number;
  logoIncluded: boolean;
  logoSkippedForSize: boolean;
}

export const RAWBT_SAFE_BASE64_LIMIT = 45000;

export function sanitizeEscPosText(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .replace(/×/g, "x")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[•·]/g, "-")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E\n]/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function wrapLine(text: string, width: number): string[] {
  const clean = sanitizeEscPosText(text);
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      if (word.length <= width) {
        current = word;
      } else {
        for (let i = 0; i < word.length; i += width) {
          lines.push(word.slice(i, i + width));
        }
      }
      continue;
    }
    if (current.length + 1 + word.length <= width) {
      current += " " + word;
    } else {
      lines.push(current);
      if (word.length <= width) {
        current = word;
      } else {
        for (let i = 0; i < word.length; i += width) {
          const chunk = word.slice(i, i + width);
          if (i + width < word.length) lines.push(chunk);
          else current = chunk;
        }
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatTwoColumns(left: string, right: string, width: number): string[] {
  const cleanLeft = sanitizeEscPosText(left);
  const cleanRight = sanitizeEscPosText(right);
  if (cleanLeft.length + 1 + cleanRight.length <= width) {
    const spaces = width - cleanLeft.length - cleanRight.length;
    return [cleanLeft + " ".repeat(spaces) + cleanRight];
  }
  const wrappedLeft = wrapLine(cleanLeft, width);
  if (wrappedLeft.length === 0) {
    return [cleanRight.padStart(width, " ")];
  }
  const last = wrappedLeft[wrappedLeft.length - 1];
  if (last.length + 1 + cleanRight.length <= width) {
    wrappedLeft[wrappedLeft.length - 1] =
      last + " ".repeat(width - last.length - cleanRight.length) + cleanRight;
    return wrappedLeft;
  }
  wrappedLeft.push(cleanRight.padStart(width, " "));
  return wrappedLeft;
}

function formatMetaRow(
  label: string,
  value: string,
  labelWidth: number,
  totalWidth: number
): string[] {
  const cleanLabel = sanitizeEscPosText(label).padEnd(labelWidth, " ");
  const prefix = `${cleanLabel}: `;
  const avail = Math.max(8, totalWidth - prefix.length);
  const wrapped = wrapLine(value || "-", avail);
  if (wrapped.length === 0) return [prefix + "-"];
  return wrapped.map((part, idx) =>
    idx === 0 ? prefix + part : " ".repeat(prefix.length) + part
  );
}

function loadCorsImage(url: string, timeoutMs = 3000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === "undefined" || !url) {
      resolve(null);
      return;
    }
    let settled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(img);
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    };
    img.src = url;
  });
}

function drawFallbackCircularEmblem(
  ctx: CanvasRenderingContext2D,
  size: number
): void {
  const c = size / 2;
  ctx.save();
  ctx.fillStyle = "#111111";
  ctx.beginPath();
  ctx.arc(c, c, c - 2, 0, Math.PI * 2);
  ctx.fill();

  // Ring putih di bagian dalam
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(2, Math.round(size * 0.04));
  ctx.beginPath();
  ctx.arc(c, c, c * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  // Gelombang tabung cuci sederhana di tengah
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(c, c + size * 0.05, c * 0.34, 0, Math.PI);
  ctx.fill();
  ctx.restore();
}

/**
 * Mengonversi logo (atau emblem fallback) ke bitmap monokrom berbentuk lingkaran
 * dalam format perintah raster ESC/POS GS v 0 (lebar kelipatan 8 px).
 */
export async function buildCircularLogoRaster(
  logoUrl: string | undefined,
  sizePx: number
): Promise<Uint8Array | null> {
  if (typeof document === "undefined") return null;
  const alignedSize = Math.max(64, Math.floor(sizePx / 8) * 8);
  const canvas = document.createElement("canvas");
  canvas.width = alignedSize;
  canvas.height = alignedSize;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, alignedSize, alignedSize);

  const img = logoUrl?.trim() ? await loadCorsImage(logoUrl.trim()) : null;
  const radius = alignedSize / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(radius, radius, radius - 1, 0, Math.PI * 2);
  ctx.clip();

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    try {
      const scale = Math.max(
        alignedSize / img.naturalWidth,
        alignedSize / img.naturalHeight
      );
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const dx = (alignedSize - drawW) / 2;
      const dy = (alignedSize - drawH) / 2;
      ctx.drawImage(img, dx, dy, drawW, drawH);
    } catch {
      drawFallbackCircularEmblem(ctx, alignedSize);
    }
  } else {
    drawFallbackCircularEmblem(ctx, alignedSize);
  }
  ctx.restore();

  // Garis tepi lingkaran tipis agar batas bulat tetap jelas di kertas thermal
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(radius, radius, radius - 1.5, 0, Math.PI * 2);
  ctx.stroke();

  let imageData: ImageData;
  try {
    imageData = ctx.getImageData(0, 0, alignedSize, alignedSize);
  } catch {
    return null;
  }

  // Konversi ke luminance grayscale lalu Atkinson dithering agar logo tetap tajam
  const lum = new Float32Array(alignedSize * alignedSize);
  const px = imageData.data;
  for (let i = 0; i < alignedSize * alignedSize; i++) {
    const r = px[i * 4];
    const g = px[i * 4 + 1];
    const b = px[i * 4 + 2];
    const a = px[i * 4 + 3] / 255;
    const blendedR = r * a + 255 * (1 - a);
    const blendedG = g * a + 255 * (1 - a);
    const blendedB = b * a + 255 * (1 - a);
    lum[i] = 0.299 * blendedR + 0.587 * blendedG + 0.114 * blendedB;
  }

  for (let y = 0; y < alignedSize; y++) {
    for (let x = 0; x < alignedSize; x++) {
      const idx = y * alignedSize + x;
      const oldPixel = lum[idx];
      const newPixel = oldPixel < 165 ? 0 : 255;
      lum[idx] = newPixel;
      const err = (oldPixel - newPixel) / 8;
      if (x + 1 < alignedSize) lum[idx + 1] += err;
      if (x + 2 < alignedSize) lum[idx + 2] += err;
      if (y + 1 < alignedSize) {
        if (x - 1 >= 0) lum[idx + alignedSize - 1] += err;
        lum[idx + alignedSize] += err;
        if (x + 1 < alignedSize) lum[idx + alignedSize + 1] += err;
      }
      if (y + 2 < alignedSize) {
        lum[idx + alignedSize * 2] += err;
      }
    }
  }

  const bytesPerRow = alignedSize / 8;
  const xL = bytesPerRow & 0xff;
  const xH = (bytesPerRow >> 8) & 0xff;
  const yL = alignedSize & 0xff;
  const yH = (alignedSize >> 8) & 0xff;

  const raster = new Uint8Array(8 + bytesPerRow * alignedSize);
  raster[0] = 0x1d; // GS
  raster[1] = 0x76; // v
  raster[2] = 0x30; // 0
  raster[3] = 0x00; // Normal mode
  raster[4] = xL;
  raster[5] = xH;
  raster[6] = yL;
  raster[7] = yH;

  let offset = 8;
  for (let y = 0; y < alignedSize; y++) {
    for (let bx = 0; bx < bytesPerRow; bx++) {
      let byteVal = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = bx * 8 + bit;
        if (lum[y * alignedSize + x] < 128) {
          byteVal |= 1 << (7 - bit);
        }
      }
      raster[offset++] = byteVal;
    }
  }
  return raster;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, Array.from(slice));
  }
  return btoa(binary);
}

function encodeEscPosLines(lines: string[]): number[] {
  const out: number[] = [];
  for (const line of lines) {
    // Jangan sanitize di sini: spasi penata kolom (Total/Bayar rata kanan,
    // label meta) harus dipertahankan apa adanya.
    const clean = line.replace(/[^\x20-\x7E]/g, " ");
    for (let i = 0; i < clean.length; i++) {
      const code = clean.charCodeAt(i);
      out.push(code >= 32 && code <= 126 ? code : 63);
    }
    out.push(0x0a); // LF
  }
  return out;
}

/** "19 Des 2026 | 19.38" — pendek supaya muat satu baris 58mm (32 kolom). */
function tanggalJamPendek(value: string | null | undefined): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return sanitizeEscPosText(value);
  const bulan = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getDate()} ${bulan[d.getMonth()]} ${d.getFullYear()} | ${pad(d.getHours())}.${pad(d.getMinutes())}`;
}

export async function buildEscPosReceipt(
  payload: ThermalReceiptPayload,
  options: {
    paperWidth: PaperWidth;
    showLogo: boolean;
  }
): Promise<EscPosBuildResult> {
  const width = options.paperWidth === "58" ? 32 : 48;
  const divider = "-".repeat(width);
  const labelWidth = 9;

  const logoRaster = options.showLogo
    ? await buildCircularLogoRaster(
        payload.laundryLogoUrl,
        options.paperWidth === "58" ? 96 : 112
      )
    : null;

  function assemble(withLogoRaster: Uint8Array | null): Uint8Array {
    const buf: number[] = [];
    const pushBytes = (...arr: number[]) => buf.push(...arr);
    const pushText = (lines: string[]) => buf.push(...encodeEscPosLines(lines));

    // ESC @ (Reset printer)
    pushBytes(0x1b, 0x40);
    // Align center
    pushBytes(0x1b, 0x61, 0x01);

    if (withLogoRaster && withLogoRaster.length > 0) {
      for (let i = 0; i < withLogoRaster.length; i++) {
        buf.push(withLogoRaster[i]);
      }
      pushBytes(0x0a);
    }

    const brandName =
      (payload.laundryName || "").trim() || DEFAULT_LAUNDRY_CONFIG.name;
    const brandCode = (payload.laundryCode || "").trim();
    const headerTitle = brandCode ? `${brandName} (${brandCode})` : brandName;
    const tagline =
      (payload.laundryTagline || "").trim() || DEFAULT_LAUNDRY_CONFIG.tagline;

    // Bold ON untuk nama & kode laundry
    pushBytes(0x1b, 0x45, 0x01);
    pushText(wrapLine(headerTitle, width));
    pushBytes(0x1b, 0x45, 0x00);

    for (const tLine of tagline.split(/\r?\n/)) {
      pushText(wrapLine(tLine, width));
    }
    if (payload.laundryAddress?.trim()) {
      pushText(wrapLine(payload.laundryAddress.trim(), width));
    }
    const contactParts = [
      payload.laundryPhone?.trim() ? `WA ${payload.laundryPhone.trim()}` : "",
      payload.laundryContact?.trim() || "",
    ].filter(Boolean);
    if (contactParts.length > 0) {
      pushText(wrapLine(contactParts.join(" - "), width));
    }

    // Align left
    pushBytes(0x1b, 0x61, 0x00);
    pushText([divider]);

    // Nama pelanggan besar di atas nota, mudah dibaca saat pengambilan
    pushBytes(0x1b, 0x61, 0x01); // center
    pushBytes(0x1b, 0x45, 0x01); // bold
    pushBytes(0x1d, 0x21, 0x11); // double width + double height
    pushText(wrapLine(payload.customerName || "Pelanggan Umum", Math.floor(width / 2)));
    pushBytes(0x1d, 0x21, 0x00); // normal size
    pushBytes(0x1b, 0x45, 0x00);
    pushBytes(0x1b, 0x61, 0x00); // left
    pushText([divider]);

    pushText([
      ...formatMetaRow("No. Nota", payload.orderNumber || "-", labelWidth, width),
      ...formatMetaRow(
        "Tgl Masuk",
        tanggalJamPendek(payload.createdAt),
        labelWidth,
        width
      ),
      ...formatMetaRow(
        "Est",
        payload.estimatedDone
          ? tanggalJamPendek(
              payload.estimatedDone.length <= 10
                ? `${payload.estimatedDone}T${tanggalJamDetik(payload.createdAt).slice(-8)}`
                : payload.estimatedDone
            )
          : "-",
        labelWidth,
        width
      ),
      divider,
    ]);

    for (const item of payload.items) {
      const qtyNum = Number(item.qty) || 0;
      const priceNum = Number(item.price) || 0;
      const subNum = Number(item.subtotal) || 0;
      const unitLabel = formatUnitLabel(item.unit);

      pushBytes(0x1b, 0x45, 0x01);
      pushText(wrapLine(item.service_name, width));
      pushBytes(0x1b, 0x45, 0x00);

      pushText(
        formatTwoColumns(
          `${qtyNum} ${unitLabel} x ${rupiah(priceNum)}`,
          rupiah(subNum),
          width
        )
      );

      if (priceNum > 0 && subNum > Math.round(qtyNum * priceNum)) {
        const billedQty = Math.round((subNum / priceNum) * 10) / 10;
        pushText(wrapLine(`Min. ${billedQty} ${unitLabel}`, width));
      }
    }

    if (payload.notes?.trim()) {
      pushText(wrapLine(`Catatan: ${payload.notes.trim()}`, width));
    }

    const totalNum = Math.max(0, Number(payload.total) || 0);
    const hasPaid =
      payload.paidAmount !== undefined && payload.paidAmount !== null;
    const paidNum = hasPaid ? Math.max(0, Number(payload.paidAmount) || 0) : 0;
    const changeNum = paidNum >= totalNum ? paidNum - totalNum : 0;

    pushText([divider]);
    pushBytes(0x1b, 0x45, 0x01);
    pushText(formatTwoColumns("Total", rupiah(totalNum), width));
    pushBytes(0x1b, 0x45, 0x00);

    if (hasPaid && (paidNum > 0 || payload.paymentStatus === "lunas")) {
      pushText(formatTwoColumns("Bayar", rupiah(paidNum), width));
      if (paidNum >= totalNum) {
        pushText(formatTwoColumns("Kembalian", rupiah(changeNum), width));
      } else if (paidNum > 0) {
        pushText(
          formatTwoColumns("Kurang", rupiah(totalNum - paidNum), width)
        );
      }
    }

    pushBytes(0x1b, 0x61, 0x01); // center
    pushBytes(0x1b, 0x45, 0x01); // bold
    pushText([
      payload.paymentStatus === "lunas"
        ? "--- LUNAS ---"
        : "--- BELUM LUNAS ---",
    ]);
    pushBytes(0x1b, 0x45, 0x00);
    pushBytes(0x1b, 0x61, 0x00); // left

    pushBytes(0x1b, 0x61, 0x01); // Center
    pushText(wrapLine("Terima kasih sudah mempercayakan cucian Anda kepada kami.", width));
    pushBytes(0x1b, 0x45, 0x00);

    // Feed 3 baris lalu potong kertas (partial cut jika printer mendukung)
    pushBytes(0x0a, 0x0a, 0x0a);
    pushBytes(0x1d, 0x56, 0x42, 0x00);
    return new Uint8Array(buf);
  }

  let bytes = assemble(logoRaster);
  let base64 = uint8ArrayToBase64(bytes);
  let logoIncluded = Boolean(logoRaster && logoRaster.length > 0);
  let logoSkippedForSize = false;

  if (base64.length > RAWBT_SAFE_BASE64_LIMIT && logoRaster) {
    bytes = assemble(null);
    base64 = uint8ArrayToBase64(bytes);
    logoIncluded = false;
    logoSkippedForSize = true;
  }

  return {
    bytes,
    base64,
    lineWidth: width,
    logoIncluded,
    logoSkippedForSize,
  };
}
