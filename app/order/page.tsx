"use client";

import { useCallback, useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { useAuth } from "@/lib/useAuth";
import { supabase } from "@/lib/supabase";
import { linkWa, rupiah, tanggal, tanggalWaktu } from "@/lib/format";
import {
  STATUS_LABEL,
  STATUS_ORDER,
  type Order,
  type OrderStatus,
  type PaymentStatus,
} from "@/lib/types";

export default function DaftarOrder() {
  const auth = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<"semua" | OrderStatus>("semua");
  const [cari, setCari] = useState("");
  const [error, setError] = useState("");

  const muat = useCallback(async () => {
    if (!supabase || !auth.profile) return;
    const { data, error } = await supabase
      .from("orders")
      .select("*, customers(name, phone), order_items(*)")
      .eq("laundry_id", auth.profile.laundry_id)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) setError(error.message);
    else setOrders((data as Order[]) ?? []);
  }, [auth.profile]);

  useEffect(() => {
    muat();
  }, [muat]);

  async function ubahStatus(order: Order, status: OrderStatus) {
    if (!supabase) return;
    const { error } = await supabase
      .from("orders")
      .update({ status })
      .eq("id", order.id);
    if (error) setError(error.message);
    else muat();
  }

  async function ubahBayar(order: Order, payment_status: PaymentStatus) {
    if (!supabase) return;
    const { error } = await supabase
      .from("orders")
      .update({ payment_status })
      .eq("id", order.id);
    if (error) setError(error.message);
    else muat();
  }

  const tampil = orders.filter((o) => {
    if (filter !== "semua" && o.status !== filter) return false;
    if (!cari.trim()) return true;
    const q = cari.toLowerCase();
    return (
      o.order_number.toLowerCase().includes(q) ||
      (o.customers?.name ?? "").toLowerCase().includes(q) ||
      (o.customers?.phone ?? "").includes(q)
    );
  });

  function pesanNota(o: Order): string {
    const notaUrl = `${window.location.origin}/nota/${o.public_token}`;
    return (
      `Halo ${o.customers?.name ?? ""}, ini nota laundry Anda.\n` +
      `Nomor order: ${o.order_number}\n` +
      `Total: ${rupiah(Number(o.total))} (${o.payment_status === "lunas" ? "Lunas" : "Belum lunas"})\n` +
      `Perkiraan selesai: ${tanggal(o.estimated_done)}\n` +
      `Nota digital: ${notaUrl}`
    );
  }

  function pesanSelesai(o: Order): string {
    const notaUrl = `${window.location.origin}/nota/${o.public_token}`;
    return (
      `Halo ${o.customers?.name ?? ""}, cucian Anda sudah selesai dan bisa diambil.\n` +
      `Nomor order: ${o.order_number}\n` +
      `Total: ${rupiah(Number(o.total))} (${o.payment_status === "lunas" ? "Lunas" : "Belum lunas, dibayar saat pengambilan"})\n` +
      `Nota digital: ${notaUrl}\n` +
      `Terima kasih.`
    );
  }

  return (
    <Shell auth={auth}>
      <h1>Daftar Order</h1>
      <div className="card">
        <div className="row">
          <select
            aria-label="Saring status"
            value={filter}
            onChange={(e) => setFilter(e.target.value as typeof filter)}
            style={{ maxWidth: 220 }}
          >
            <option value="semua">Semua status</option>
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
          <input
            placeholder="Cari nama, nomor WA, atau nomor order"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            style={{ flex: 1, minWidth: 200 }}
          />
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {tampil.length === 0 && (
        <div className="card">
          <p className="muted">Belum ada order yang cocok.</p>
        </div>
      )}

      {tampil.map((o) => (
        <div className="card" key={o.id}>
          <div className="row spread">
            <div>
              <strong>{o.customers?.name ?? "-"}</strong>{" "}
              <span className="muted small">{o.customers?.phone}</span>
              <div className="muted small">
                {o.order_number} · {tanggalWaktu(o.created_at)} · perkiraan
                selesai {tanggal(o.estimated_done)}
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <strong>{rupiah(Number(o.total))}</strong>
              <div>
                <span className={`badge badge-${o.status}`}>
                  {STATUS_LABEL[o.status]}
                </span>{" "}
                <span
                  className={`badge ${o.payment_status === "lunas" ? "badge-lunas" : "badge-belum"}`}
                >
                  {o.payment_status === "lunas" ? "Lunas" : "Belum lunas"}
                </span>
              </div>
            </div>
          </div>

          <div className="muted small" style={{ marginTop: 8 }}>
            {(o.order_items ?? [])
              .map((i) => `${i.service_name} ${i.qty} ${i.unit}`)
              .join(" · ")}
            {o.notes ? ` · Catatan: ${o.notes}` : ""}
          </div>

          <div className="row" style={{ marginTop: 12 }}>
            <select
              aria-label="Ubah status cucian"
              value={o.status}
              onChange={(e) => ubahStatus(o, e.target.value as OrderStatus)}
              style={{ maxWidth: 200 }}
            >
              {STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            <select
              aria-label="Ubah status pembayaran"
              value={o.payment_status}
              onChange={(e) =>
                ubahBayar(o, e.target.value as PaymentStatus)
              }
              style={{ maxWidth: 200 }}
            >
              <option value="belum_lunas">Belum lunas</option>
              <option value="lunas">Lunas</option>
            </select>
          </div>

          <div className="row" style={{ marginTop: 10 }}>
            <a
              className="btn btn-wa btn-small"
              href={linkWa(o.customers?.phone ?? "", pesanNota(o))}
              target="_blank"
              rel="noreferrer"
            >
              WA Nota
            </a>
            <a
              className="btn btn-wa btn-small"
              href={linkWa(o.customers?.phone ?? "", pesanSelesai(o))}
              target="_blank"
              rel="noreferrer"
            >
              WA Cucian Selesai
            </a>
            <a className="btn btn-ghost btn-small" href={`/nota/${o.public_token}`}>
              Lihat / Cetak Nota
            </a>
          </div>
        </div>
      ))}
    </Shell>
  );
}
