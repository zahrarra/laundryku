import { DEFAULT_LAUNDRY_CONFIG } from "./config";
import { rupiah, tanggal, tanggalWaktu } from "./format";
import { buildWaNotaMessage, NOTA_WA_NOTE } from "./nota";
import { formatUnitLabel } from "./pricing";
import { STATUS_LABEL, type OrderStatus, type PaymentStatus } from "./types";

export interface NotaImageItem {
  service_name: string;
  unit: string;
  qty: number;
  price: number;
  subtotal: number;
}

export interface NotaImagePayload {
  laundryName: string;
  laundryCode?: string;
  laundryLogoUrl?: string;
  laundryAddress?: string;
  laundryPhone?: string;
  laundryContact?: string;
  orderNumber: string;
  createdAt: string;
  customerName: string;
  customerPhone?: string;
  items: NotaImageItem[];
  total: number;
  paidAmount?: number;
  paymentStatus: PaymentStatus;
  orderStatus?: OrderStatus;
  estimatedDone?: string | null;
  cashierName?: string;
  notes?: string;
  notaUrl?: string;
}

export function buildWaImageCaption(payload: NotaImagePayload): string {
  return buildWaNotaMessage({
    laundryName: payload.laundryName,
    laundryAddress: payload.laundryAddress,
    laundryPhone: payload.laundryPhone,
    laundryContact: payload.laundryContact,
    customerName: payload.customerName || "Pelanggan",
    customerPhone: payload.customerPhone,
    orderNumber: payload.orderNumber,
    createdAt: payload.createdAt,
    items: payload.items,
    total: payload.total,
    paidAmount: payload.paidAmount,
    paymentStatus: payload.paymentStatus,
    estimatedDone: payload.estimatedDone,
    notaUrl: payload.notaUrl,
  });
}

function loadCorsImage(
  url: string,
  timeoutMs = 3500
): Promise<HTMLImageElement | null> {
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

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = (text || "").trim().replace(/\s+/g, " ");
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      if (ctx.measureText(word).width <= maxWidth) {
        line = word;
      } else {
        // Pecah kata yang sangat panjang agar tidak terpotong
        let slice = "";
        for (const ch of word) {
          if (ctx.measureText(slice + ch).width <= maxWidth) {
            slice += ch;
          } else {
            if (slice) lines.push(slice);
            slice = ch;
          }
        }
        line = slice;
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCircularLogoOrInitials(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  cy: number,
  radius: number,
  codeText: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.clip();

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    try {
      const diameter = radius * 2;
      const scale = Math.max(
        diameter / img.naturalWidth,
        diameter / img.naturalHeight
      );
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      ctx.drawImage(img, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
    } catch {
      ctx.fillStyle = "#dbeafe";
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      ctx.fillStyle = "#0f3d82";
      ctx.font = `700 ${Math.round(radius * 0.56)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(codeText.slice(0, 4) || "LK", cx, cy);
    }
  } else {
    ctx.fillStyle = "#dbeafe";
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.fillStyle = "#0f3d82";
    ctx.font = `700 ${Math.round(radius * 0.56)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(codeText.slice(0, 4) || "LK", cx, cy);
  }
  ctx.restore();

  // Ring luar agar tepi lingkaran terlihat bersih
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export interface GeneratedNotaImage {
  file: File;
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Merender gambar nota transaksi beresolusi jelas untuk layar HP ke format PNG.
 * Menghitung tinggi secara dinamis sehingga rincian dan footer tidak pernah terpotong.
 */
export async function generateNotaImage(
  payload: NotaImagePayload
): Promise<GeneratedNotaImage> {
  const outerW = 760;
  const outerPad = 24;
  const cardX = outerPad;
  const cardW = outerW - outerPad * 2;
  const bodyPad = 30;
  const innerW = cardW - bodyPad * 2;

  const fontBody = '"Hanken Grotesk", "Segoe UI", system-ui, -apple-system, sans-serif';
  const fontDisplay = '"Outfit", "Segoe UI", system-ui, -apple-system, sans-serif';
  const fontMono = '"JetBrains Mono", "Consolas", ui-monospace, monospace';

  const brandName =
    (payload.laundryName || "").trim() || DEFAULT_LAUNDRY_CONFIG.name;
  const brandCode =
    (payload.laundryCode || "").trim() || DEFAULT_LAUNDRY_CONFIG.code;
  const address = (payload.laundryAddress || "").trim();
  const waPhone = (payload.laundryPhone || "").trim();
  const contactInfo = (payload.laundryContact || "").trim();

  const logoImg = payload.laundryLogoUrl?.trim()
    ? await loadCorsImage(payload.laundryLogoUrl.trim())
    : null;

  // Canvas ukur sementara untuk wrapping akurat
  const measureCanvas = document.createElement("canvas");
  measureCanvas.width = outerW;
  measureCanvas.height = 100;
  const mctx = measureCanvas.getContext("2d")!;

  mctx.font = `700 28px ${fontDisplay}`;
  const headerTextMaxW = innerW - 104;
  const nameLines = wrapCanvasText(mctx, brandName, headerTextMaxW);

  mctx.font = `500 17px ${fontBody}`;
  const contactSummary = [
    address,
    waPhone ? `WA: ${waPhone}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const headerSubLines = contactSummary
    ? wrapCanvasText(mctx, contactSummary, headerTextMaxW)
    : [];

  const headerContentH = Math.max(
    84,
    nameLines.length * 34 + 34 + headerSubLines.length * 23
  );
  const headerH = 26 + headerContentH + 26;
  const subBandH = 54;

  // Semua layanan dalam satu nota ditampilkan
  const activeItems = payload.items;
  mctx.font = `700 21px ${fontBody}`;
  let itemBoxH = -12;
  const computedItems = activeItems.map((item) => {
    const qtyNum = Number(item.qty) || 0;
    const priceNum = Number(item.price) || 0;
    const subNum = Number(item.subtotal) || 0;
    const unitLabel = formatUnitLabel(item.unit);
    const minApplied =
      priceNum > 0 && subNum > Math.round(qtyNum * priceNum);
    const billedQty = minApplied
      ? Math.round((subNum / priceNum) * 10) / 10
      : qtyNum;

    const svcLines = wrapCanvasText(mctx, item.service_name, innerW - 36);
    const boxH =
      20 +
      svcLines.length * 28 +
      10 +
      28 +
      (minApplied ? 28 : 0) +
      18;
    itemBoxH += boxH + 12;
    return {
      svcLines,
      qtyText: `${qtyNum} ${unitLabel} × ${rupiah(priceNum)}`,
      subText: rupiah(subNum),
      minText: minApplied ? `Dihitung min. ${billedQty} ${unitLabel}` : "",
      boxH,
    };
  });

  mctx.font = `500 17px ${fontBody}`;
  const notesLines = payload.notes?.trim()
    ? wrapCanvasText(mctx, `Catatan: ${payload.notes.trim()}`, innerW - 28)
    : [];
  const notesBoxH = notesLines.length > 0 ? 18 + notesLines.length * 24 + 14 : 0;

  const totalNum = Math.max(0, Number(payload.total) || 0);
  const hasPaid =
    payload.paidAmount !== undefined && payload.paidAmount !== null;
  const paidNum = hasPaid ? Math.max(0, Number(payload.paidAmount) || 0) : 0;
  const showCashBreakdown =
    hasPaid && (paidNum > 0 || payload.paymentStatus === "lunas");

  const metaBlockH = 148;
  const paymentRowsH =
    56 + // Total tagihan
    38 + // Status pembayaran
    (showCashBreakdown ? 68 : 0);

  mctx.font = `500 16px ${fontBody}`;
  const footerThanksLines = wrapCanvasText(
    mctx,
    `Terima kasih sudah mempercayakan cucian Anda kepada ${brandName}.`,
    innerW
  );
  const footerMeta = [contactInfo]
    .filter(Boolean)
    .join(" · ");
  const footerMetaLines = wrapCanvasText(mctx, footerMeta, innerW);
  mctx.font = `500 14px ${fontBody}`;
  const noteLines = NOTA_WA_NOTE.flatMap((line) =>
    wrapCanvasText(mctx, line, innerW)
  );
  const footerH =
    22 +
    footerThanksLines.length * 22 +
    8 +
    footerMetaLines.length * 22 +
    16 +
    noteLines.length * 20 +
    24;

  const cardH =
    headerH +
    subBandH +
    26 +
    metaBlockH +
    24 +
    (computedItems.length > 0 ? 28 + itemBoxH : 44) +
    24 +
    paymentRowsH +
    (notesBoxH > 0 ? 16 + notesBoxH : 0) +
    24 +
    footerH;

  const totalH = outerPad * 2 + cardH;

  // Render canvas sesungguhnya (resolusi 2x agar tajam saat dikirim lewat WA)
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = outerW * scale;
  canvas.height = totalH * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);

  // Latar belakang luar
  ctx.fillStyle = "#eef2f7";
  ctx.fillRect(0, 0, outerW, totalH);

  // Bayangan & kartu putih
  ctx.save();
  drawRoundedRect(ctx, cardX, outerPad, cardW, cardH, 22);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.clip();

  let y = outerPad;

  // Header Navy Identitas Laundry Dinamis
  const grad = ctx.createLinearGradient(cardX, y, cardX + cardW, y + headerH);
  grad.addColorStop(0, "#0b2d61");
  grad.addColorStop(1, "#0f3d82");
  ctx.fillStyle = grad;
  ctx.fillRect(cardX, y, cardW, headerH);

  const logoRadius = 42;
  const logoCx = cardX + bodyPad + logoRadius;
  const logoCy = y + headerH / 2;
  drawCircularLogoOrInitials(ctx, logoImg, logoCx, logoCy, logoRadius, brandCode);

  const hTextX = cardX + bodyPad + logoRadius * 2 + 20;
  let hy = y + 26;

  // Badge kode laundry
  ctx.font = `700 14px ${fontMono}`;
  const codeBadgeW = Math.max(58, ctx.measureText(brandCode).width + 20);
  drawRoundedRect(ctx, hTextX, hy, codeBadgeW, 24, 999);
  ctx.fillStyle = "rgba(134, 242, 228, 0.18)";
  ctx.fill();
  ctx.strokeStyle = "rgba(134, 242, 228, 0.5)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#86f2e4";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(brandCode, hTextX + codeBadgeW / 2, hy + 12);

  hy += 34;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 28px ${fontDisplay}`;
  for (const line of nameLines) {
    ctx.fillText(line, hTextX, hy);
    hy += 34;
  }

  if (headerSubLines.length > 0) {
    hy += 2;
    ctx.fillStyle = "#dbeafe";
    ctx.font = `500 17px ${fontBody}`;
    for (const line of headerSubLines) {
      ctx.fillText(line, hTextX, hy);
      hy += 23;
    }
  }

  y += headerH;

  // Sub-band Nomor Nota
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(cardX, y, cardW, subBandH);
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cardX, y + subBandH);
  ctx.lineTo(cardX + cardW, y + subBandH);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#475569";
  ctx.font = `700 14px ${fontBody}`;
  ctx.fillText("NOTA TRANSAKSI", cardX + bodyPad, y + subBandH / 2);

  ctx.textAlign = "right";
  ctx.fillStyle = "#0f3d82";
  ctx.font = `700 19px ${fontMono}`;
  ctx.fillText(payload.orderNumber, cardX + cardW - bodyPad, y + subBandH / 2);

  y += subBandH + 26;

  // Metadata 2 kolom
  const leftX = cardX + bodyPad;
  const rightColX = cardX + bodyPad + innerW * 0.52;

  const drawMetaCell = (
    x: number,
    cy: number,
    label: string,
    val: string,
    bold = true
  ) => {
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#64748b";
    ctx.font = `600 14px ${fontBody}`;
    ctx.fillText(label.toUpperCase(), x, cy);
    ctx.fillStyle = "#0f172a";
    ctx.font = `${bold ? "700" : "600"} 18px ${fontBody}`;
    const trimmed =
      ctx.measureText(val).width > innerW * 0.45
        ? wrapCanvasText(ctx, val, innerW * 0.45)[0] || val
        : val;
    ctx.fillText(trimmed, x, cy + 20);
  };

  drawMetaCell(leftX, y, "Pelanggan", payload.customerName || "Pelanggan Umum");
  drawMetaCell(
    rightColX,
    y,
    "Tanggal Transaksi",
    tanggalWaktu(payload.createdAt),
    false
  );
  y += 66;

  if (payload.customerPhone?.trim() && payload.customerPhone.trim() !== "-") {
    drawMetaCell(leftX, y, "No. Tlp", payload.customerPhone.trim(), false);
  }
  const estLabel = payload.estimatedDone
    ? `${payload.estimatedDone} | ${payload.createdAt ? new Date(payload.createdAt).toTimeString().slice(0, 8) : "00:00:00"}`
    : "-";
  drawMetaCell(rightColX, y, "Est", estLabel, false);
  y += 82;

  // Garis putus-putus
  ctx.save();
  ctx.setLineDash([7, 6]);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(leftX, y);
  ctx.lineTo(cardX + cardW - bodyPad, y);
  ctx.stroke();
  ctx.restore();
  y += 24;

  // Rincian Layanan
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#475569";
  ctx.font = `700 14px ${fontBody}`;
  ctx.fillText("LAYANAN DIPILIH", leftX, y);
  y += 28;

  if (computedItems.length > 0) {
   for (const item of computedItems) {
    drawRoundedRect(ctx, leftX, y, innerW, item.boxH, 14);
    ctx.fillStyle = "#f8fafc";
    ctx.fill();
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    let iy = y + 20;
    ctx.fillStyle = "#0f172a";
    ctx.font = `700 21px ${fontBody}`;
    for (const line of item.svcLines) {
      ctx.fillText(line, leftX + 18, iy);
      iy += 28;
    }

    iy += 10;
    ctx.fillStyle = "#475569";
    ctx.font = `600 17px ${fontMono}`;
    ctx.fillText(item.qtyText, leftX + 18, iy);

    ctx.textAlign = "right";
    ctx.fillStyle = "#0f172a";
    ctx.font = `700 20px ${fontMono}`;
    ctx.fillText(item.subText, leftX + innerW - 18, iy - 1);

    if (item.minText) {
      iy += 28;
      ctx.textAlign = "left";
      ctx.fillStyle = "#b45309";
      ctx.font = `600 15px ${fontBody}`;
      ctx.fillText(item.minText, leftX + 18, iy);
    }

    y += item.boxH + 12;
   }
    y -= 12;
  } else {
    ctx.fillStyle = "#64748b";
    ctx.font = `500 17px ${fontBody}`;
    ctx.fillText("Belum ada layanan.", leftX, y + 6);
    y += 44;
  }

  y += 24;
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftX, y);
  ctx.lineTo(cardX + cardW - bodyPad, y);
  ctx.stroke();
  y += 20;

  // Total & Pembayaran
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#0f172a";
  ctx.font = `700 20px ${fontBody}`;
  ctx.fillText("Total Tagihan", leftX, y + 18);

  ctx.textAlign = "right";
  ctx.fillStyle = "#0f3d82";
  ctx.font = `700 30px ${fontDisplay}`;
  ctx.fillText(rupiah(totalNum), leftX + innerW, y + 18);
  y += 48;

  // Status Pembayaran Badge
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#475569";
  ctx.font = `600 16px ${fontBody}`;
  ctx.fillText("Status Pembayaran", leftX, y + 15);

  const isLunas = payload.paymentStatus === "lunas";
  const badgeText = isLunas ? "LUNAS" : "BELUM LUNAS";
  ctx.font = `700 14px ${fontBody}`;
  const badgeW = ctx.measureText(badgeText).width + 24;
  drawRoundedRect(ctx, leftX + innerW - badgeW, y + 1, badgeW, 28, 999);
  ctx.fillStyle = isLunas ? "#ccfbf1" : "#fef3c7";
  ctx.fill();
  ctx.fillStyle = isLunas ? "#0f766e" : "#b45309";
  ctx.textAlign = "center";
  ctx.fillText(badgeText, leftX + innerW - badgeW / 2, y + 15);
  y += 38;

  if (showCashBreakdown) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#475569";
    ctx.font = `500 16px ${fontBody}`;
    ctx.fillText("Uang Diterima", leftX, y + 14);
    ctx.textAlign = "right";
    ctx.fillStyle = "#0f172a";
    ctx.font = `700 17px ${fontMono}`;
    ctx.fillText(rupiah(paidNum), leftX + innerW, y + 14);
    y += 32;

    const kembalian = paidNum >= totalNum ? paidNum - totalNum : 0;
    const kurang = paidNum < totalNum ? totalNum - paidNum : 0;
    ctx.textAlign = "left";
    ctx.fillStyle = "#475569";
    ctx.font = `500 16px ${fontBody}`;
    ctx.fillText(kurang > 0 ? "Kurang Bayar" : "Kembalian", leftX, y + 14);
    ctx.textAlign = "right";
    ctx.fillStyle = kurang > 0 ? "#b45309" : "#166534";
    ctx.font = `700 17px ${fontMono}`;
    ctx.fillText(
      rupiah(kurang > 0 ? kurang : kembalian),
      leftX + innerW,
      y + 14
    );
    y += 36;
  }

  if (notesBoxH > 0) {
    y += 12;
    drawRoundedRect(ctx, leftX, y, innerW, notesBoxH, 10);
    ctx.fillStyle = "#f8fafc";
    ctx.fill();
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#475569";
    ctx.font = `500 16px ${fontBody}`;
    let ny = y + 14;
    for (const line of notesLines) {
      ctx.fillText(line, leftX + 14, ny);
      ny += 24;
    }
    y += notesBoxH;
  }

  // Footer
  y += 18;
  ctx.save();
  ctx.setLineDash([7, 6]);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(leftX, y);
  ctx.lineTo(cardX + cardW - bodyPad, y);
  ctx.stroke();
  ctx.restore();

  y += 20;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#334155";
  ctx.font = `600 16px ${fontBody}`;
  for (const line of footerThanksLines) {
    ctx.fillText(line, cardX + cardW / 2, y);
    y += 22;
  }

  y += 6;
  ctx.fillStyle = "#64748b";
  ctx.font = `500 15px ${fontBody}`;
  for (const line of footerMetaLines) {
    ctx.fillText(line, cardX + cardW / 2, y);
    y += 22;
  }

  y += 10;
  ctx.textAlign = "left";
  ctx.fillStyle = "#475569";
  ctx.font = `500 14px ${fontBody}`;
  for (const line of noteLines) {
    ctx.fillText(line, leftX, y);
    y += 20;
  }

  ctx.restore();

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error("Gagal membuat file gambar PNG."));
      },
      "image/png",
      0.95
    );
  });

  const safeOrderFile = (payload.orderNumber || "nota")
    .replace(/[^A-Za-z0-9_-]/g, "-")
    .toLowerCase();
  const file = new File([blob], `nota-${safeOrderFile}.png`, {
    type: "image/png",
  });
  const dataUrl = canvas.toDataURL("image/png");

  return {
    file,
    blob,
    dataUrl,
    width: outerW,
    height: totalH,
  };
}

export function canShareNotaFile(
  sampleFile?: File,
  captionText?: string
): boolean {
  if (
    typeof window === "undefined" ||
    typeof navigator === "undefined" ||
    !window.isSecureContext
  ) {
    return false;
  }
  if (typeof navigator.share !== "function") return false;
  if (typeof navigator.canShare !== "function") return false;
  try {
    const testFile =
      sampleFile ??
      new File([new Uint8Array([137, 80, 78, 71])], "test.png", {
        type: "image/png",
      });
    const shareWithText: ShareData = captionText
      ? { files: [testFile], text: captionText }
      : { files: [testFile] };
    return (
      navigator.canShare(shareWithText) ||
      navigator.canShare({ files: [testFile] })
    );
  } catch {
    return false;
  }
}

export interface ShareNotaImageResult {
  status: "shared" | "cancelled" | "unsupported" | "gesture_expired" | "error";
  image: GeneratedNotaImage;
  caption: string;
  message: string;
}

export function downloadNotaImageFile(image: GeneratedNotaImage): void {
  if (typeof document === "undefined") return;
  const url = URL.createObjectURL(image.blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = image.file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Membagikan file gambar nota + caption tetap secara bersamaan lewat Web Share API.
 * Menggunakan gambar preGenerated bila sudah tersedia agar navigator.share() langsung
 * berjalan di dalam gesture klik tanpa kedaluwarsa.
 */
export async function shareNotaImageDirect(
  payload: NotaImagePayload,
  preGenerated?: GeneratedNotaImage | null
): Promise<ShareNotaImageResult> {
  const caption = buildWaImageCaption(payload);
  const image = preGenerated ?? (await generateNotaImage(payload));
  const title = `Nota ${payload.orderNumber} - ${
    (payload.laundryName || "").trim() || DEFAULT_LAUNDRY_CONFIG.name
  }`;

  if (!canShareNotaFile(image.file, caption)) {
    return {
      status: "unsupported",
      image,
      caption,
      message:
        "Browser atau perangkat ini tidak mendukung berbagi file gambar langsung melalui Web Share API. Unduh gambar nota lalu buka WhatsApp dengan caption.",
    };
  }

  try {
    if (navigator.clipboard && caption) {
      await navigator.clipboard.writeText(caption);
    }
  } catch {
    // Best effort saja: bila clipboard dibatasi, tetap lanjutkan navigator.share
  }

  try {
    await navigator.share({
      files: [image.file],
      title,
      text: caption,
    });
    return {
      status: "shared",
      image,
      caption,
      message:
        "Menu berbagi dibuka dan diserahkan ke aplikasi tujuan. Pastikan Anda memilih WhatsApp lalu menekan tombol Kirim pada WhatsApp.",
    };
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    if (name === "AbortError") {
      return {
        status: "cancelled",
        image,
        caption,
        message:
          "Pengiriman melalui menu berbagi dibatalkan. Anda dapat menekan Kirim WA lagi untuk mengulangi.",
      };
    }
    if (name === "NotAllowedError") {
      return {
        status: "gesture_expired",
        image,
        caption,
        message:
          "Browser memerlukan ketukan langsung setelah gambar siap. Tekan tombol Kirim Gambar via Share di pratinjau.",
      };
    }
    return {
      status: "error",
      image,
      caption,
      message:
        "Gagal membuka menu berbagi gambar: " +
        (err instanceof Error ? err.message : String(err)),
    };
  }
}
