"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Shell from "@/components/Shell";
import { useAuth } from "@/lib/useAuth";
import { supabase } from "@/lib/supabase";
import { hariIni, linkWa, rupiah, tambahHari, tanggal } from "@/lib/format";
import type { PaymentStatus, Service } from "@/lib/types";

interface Baris {
  serviceId: string;
  qty: string;
}

export default function OrderBaru() {
  const auth = useAuth();
  const router = useRouter();
  const [services, setServices] = useState<Service[]>([]);
  const [nama, setNama] = useState("");
  const [phone, setPhone] = useState("");
  const [baris, setBaris] = useState<Baris[]>([{ serviceId: "", qty: "1" }]);
  const [estimasi, setEstimasi] = useState(tambahHari(hariIni(), 2));
  const [bayar, setBayar] = useState<PaymentStatus>("belum_lunas");
  const [catatan, setCatatan] = useState("");
  const [error, setError] = useState("");
  const [sukses, setSukses] = useState<{
    orderNumber: string;
    token: string;
    total: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!supabase || !auth.profile) return;
    supabase
      .from("services")
      .select("*")
      .eq("laundry_id", auth.profile.laundry_id)
      .eq("is_active", true)
      .order("sort_order")
      .then(({ data }) => {
        const list = (data as Service[]) ?? [];
        setServices(list);
        if (list.length > 0) {
          setBaris([{ serviceId: list[0].id, qty: "1" }]);
        }
      });
  }, [auth.profile]);

  const items = useMemo(
    () =>
      baris
        .map((b) => {
          const svc = services.find((s) => s.id === b.serviceId);
          const qty = parseFloat(b.qty.replace(",", ".")) || 0;
          if (!svc || qty <= 0) return null;
          return {
            service_id: svc.id,
            service_name: svc.name,
            unit: svc.unit,
            qty,
            price: Number(svc.price),
            subtotal: qty * Number(svc.price),
          };
        })
        .filter(Boolean) as {
        service_id: string;
        service_name: string;
        unit: string;
        qty: number;
        price: number;
        subtotal: number;
      }[],
    [baris, services]
  );
  const total = items.reduce((s, i) => s + i.subtotal, 0);

  async function simpan(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !auth.profile) return;
    if (items.length === 0) {
      setError("Pilih minimal satu layanan dengan jumlah lebih dari 0.");
      return;
    }
    setLoading(true);
    setError("");
    const laundryId = auth.profile.laundry_id;

    // Pelanggan: pakai yang sudah ada (nomor sama) atau buat baru.
    const { data: customer, error: custError } = await supabase
      .from("customers")
      .upsert(
        { laundry_id: laundryId, name: nama.trim(), phone: phone.trim() },
        { onConflict: "laundry_id,phone" }
      )
      .select()
      .single();
    if (custError || !customer) {
      setLoading(false);
      setError("Gagal menyimpan pelanggan: " + (custError?.message ?? ""));
      return;
    }

    const orderNumber =
      "LDR-" +
      hariIni().replaceAll("-", "") +
      "-" +
      Math.random().toString(36).slice(2, 6).toUpperCase();

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        laundry_id: laundryId,
        customer_id: customer.id,
        order_number: orderNumber,
        status: "diterima",
        payment_status: bayar,
        total,
        estimated_done: estimasi || null,
        notes: catatan.trim(),
        created_by: auth.profile.id,
      })
      .select()
      .single();
    if (orderError || !order) {
      setLoading(false);
      setError("Gagal menyimpan order: " + (orderError?.message ?? ""));
      return;
    }

    const { error: itemError } = await supabase.from("order_items").insert(
      items.map((i) => ({ ...i, laundry_id: laundryId, order_id: order.id }))
    );
    setLoading(false);
    if (itemError) {
      setError("Order tersimpan, tapi rincian gagal: " + itemError.message);
      return;
    }
    setSukses({
      orderNumber: order.order_number,
      token: order.public_token,
      total,
    });
  }

  if (sukses) {
    const notaUrl = `${window.location.origin}/nota/${sukses.token}`;
    const pesan =
      `Halo ${nama}, terima kasih sudah laundry di ${auth.laundry?.name ?? "kami"}.\n` +
      `Nomor order: ${sukses.orderNumber}\n` +
      `Total: ${rupiah(sukses.total)} (${bayar === "lunas" ? "Lunas" : "Belum lunas"})\n` +
      `Perkiraan selesai: ${tanggal(estimasi)}\n` +
      `Nota digital: ${notaUrl}`;
    return (
      <Shell auth={auth}>
        <div className="card">
          <h1>Order tersimpan</h1>
          <p>
            Nomor order <strong>{sukses.orderNumber}</strong>, total{" "}
            <strong>{rupiah(sukses.total)}</strong>.
          </p>
          <div className="row">
            <a
              className="btn btn-wa"
              href={linkWa(phone, pesan)}
              target="_blank"
              rel="noreferrer"
            >
              Kirim Nota via WhatsApp
            </a>
            <a className="btn btn-ghost" href={`/nota/${sukses.token}`}>
              Lihat / Cetak Nota
            </a>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button
              className="btn btn-ghost"
              onClick={() => {
                setSukses(null);
                setNama("");
                setPhone("");
                setCatatan("");
                setBayar("belum_lunas");
                setBaris([
                  { serviceId: services[0]?.id ?? "", qty: "1" },
                ]);
              }}
            >
              Input Order Lain
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => router.push("/order")}
            >
              Ke Daftar Order
            </button>
          </div>
        </div>
      </Shell>
    );
  }

  return (
    <Shell auth={auth}>
      <h1>Order Baru</h1>
      <form className="card" onSubmit={simpan}>
        <label htmlFor="nama">Nama pelanggan</label>
        <input
          id="nama"
          value={nama}
          onChange={(e) => setNama(e.target.value)}
          required
        />
        <label htmlFor="phone">Nomor WhatsApp pelanggan</label>
        <input
          id="phone"
          type="tel"
          placeholder="08xxxxxxxxxx"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required
        />

        <label>Layanan</label>
        {services.length === 0 && (
          <p className="muted">
            Belum ada layanan aktif. Tambahkan dulu di Pengaturan.
          </p>
        )}
        {baris.map((b, idx) => {
          const svc = services.find((s) => s.id === b.serviceId);
          return (
            <div className="item-row" key={idx}>
              <select
                value={b.serviceId}
                onChange={(e) => {
                  const next = [...baris];
                  next[idx] = { ...next[idx], serviceId: e.target.value };
                  setBaris(next);
                }}
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {rupiah(Number(s.price))}/{s.unit}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="0"
                step="0.1"
                inputMode="decimal"
                aria-label={`Jumlah ${svc?.unit ?? ""}`}
                value={b.qty}
                onChange={(e) => {
                  const next = [...baris];
                  next[idx] = { ...next[idx], qty: e.target.value };
                  setBaris(next);
                }}
              />
              <button
                type="button"
                className="btn btn-danger btn-small"
                aria-label="Hapus baris"
                onClick={() => setBaris(baris.filter((_, i) => i !== idx))}
                disabled={baris.length === 1}
              >
                ×
              </button>
            </div>
          );
        })}
        <button
          type="button"
          className="btn btn-ghost btn-small"
          style={{ marginTop: 10 }}
          onClick={() =>
            setBaris([...baris, { serviceId: services[0]?.id ?? "", qty: "1" }])
          }
        >
          + Tambah Layanan
        </button>

        <label htmlFor="estimasi">Perkiraan selesai</label>
        <input
          id="estimasi"
          type="date"
          value={estimasi}
          onChange={(e) => setEstimasi(e.target.value)}
        />

        <label htmlFor="bayar">Status pembayaran</label>
        <select
          id="bayar"
          value={bayar}
          onChange={(e) => setBayar(e.target.value as PaymentStatus)}
        >
          <option value="belum_lunas">Belum lunas</option>
          <option value="lunas">Lunas</option>
        </select>

        <label htmlFor="catatan">Catatan (boleh kosong)</label>
        <textarea
          id="catatan"
          rows={2}
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
        />

        <div className="row spread" style={{ marginTop: 18 }}>
          <strong>Total</strong>
          <span className="nota-total">{rupiah(total)}</span>
        </div>

        {error && <div className="error">{error}</div>}
        <button className="btn btn-block" disabled={loading}>
          {loading ? "Menyimpan..." : "Simpan Order"}
        </button>
      </form>
    </Shell>
  );
}
