"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Shell from "@/components/Shell";
import { useAuth } from "@/lib/useAuth";
import { supabase } from "@/lib/supabase";
import { hariIni, linkWa, rupiah, tambahHari, tanggal } from "@/lib/format";
import type { Order, PaymentStatus, Service } from "@/lib/types";
import { STATUS_LABEL } from "@/lib/types";

export default function OrderBaru() {
  const auth = useAuth();
  const router = useRouter();
  const [services, setServices] = useState<Service[]>([]);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [nama, setNama] = useState("");
  const [phone, setPhone] = useState("");
  const [estimasi, setEstimasi] = useState(tambahHari(hariIni(), 2));
  const [bayar, setBayar] = useState<PaymentStatus>("belum_lunas");
  const [catatan, setCatatan] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [antrean, setAntrean] = useState<Order[]>([]);
  const [statistik, setStatistik] = useState({ order: 0, kg: 0, omzet: 0, siap: 0 });
  const [sukses, setSukses] = useState<{
    orderNumber: string;
    token: string;
    total: number;
  } | null>(null);

  useEffect(() => {
    if (!supabase || !auth.profile) return;
    const laundryId = auth.profile.laundry_id;
    supabase
      .from("services")
      .select("*")
      .eq("laundry_id", laundryId)
      .eq("is_active", true)
      .order("sort_order")
      .then(({ data }) => setServices((data as Service[]) ?? []));
    supabase
      .from("orders")
      .select("*, customers(name, phone), order_items(*)")
      .eq("laundry_id", laundryId)
      .order("created_at", { ascending: false })
      .limit(30)
      .then(({ data }) => {
        const list = (data as Order[]) ?? [];
        setAntrean(list.filter((o) => o.status !== "diambil").slice(0, 5));
        const hari = list.filter((o) => o.created_at.slice(0, 10) === hariIni());
        setStatistik({
          order: hari.length,
          kg: hari.reduce(
            (s, o) =>
              s +
              (o.order_items ?? [])
                .filter((i) => i.unit === "kg")
                .reduce((a, i) => a + Number(i.qty), 0),
            0
          ),
          omzet: hari.reduce((s, o) => s + Number(o.total), 0),
          siap: list.filter((o) => o.status === "selesai").length,
        });
      });
  }, [auth.profile, sukses]);

  const items = useMemo(
    () =>
      services
        .filter((s) => (qty[s.id] ?? 0) > 0)
        .map((s) => ({
          service_id: s.id,
          service_name: s.name,
          unit: s.unit,
          qty: qty[s.id],
          price: Number(s.price),
          subtotal: qty[s.id] * Number(s.price),
        })),
    [services, qty]
  );
  const total = items.reduce((s, i) => s + i.subtotal, 0);

  function ubahQty(id: string, delta: number) {
    setQty((q) => ({
      ...q,
      [id]: Math.max(0, Math.round(((q[id] ?? 0) + delta) * 10) / 10),
    }));
  }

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
    setSukses({ orderNumber: order.order_number, token: order.public_token, total });
  }

  const notaPesan = sukses
    ? `Halo ${nama}, terima kasih sudah laundry di ${auth.laundry?.name ?? "kami"}.\n` +
      `Nomor order: ${sukses.orderNumber}\n` +
      `Total: ${rupiah(sukses.total)} (${bayar === "lunas" ? "Lunas" : "Belum lunas"})\n` +
      `Perkiraan selesai: ${tanggal(estimasi)}\n` +
      `Nota digital: ${typeof window !== "undefined" ? window.location.origin : ""}/nota/${sukses.token}`
    : "";

  return (
    <Shell auth={auth}>
      <div className="pos-head">
        <div>
          <h1>
            Meja Kasir <span>{auth.laundry?.name ?? "LaundryKu"}</span> — Input Order Cepat
          </h1>
          <p>
            Pilih layanan, atur berat cucian untuk hitung harga otomatis, lalu simpan ke
            Supabase &amp; kirim nota via WhatsApp.
          </p>
        </div>
        <span className="pos-date">{tanggal(hariIni())}</span>
      </div>

      <div className="pos-stats">
        <div>
          <small>Order Masuk Hari Ini</small>
          <strong>
            {statistik.order} Order ({statistik.kg} kg)
          </strong>
        </div>
        <div>
          <small>Omzet Hari Ini</small>
          <strong>{rupiah(statistik.omzet)}</strong>
        </div>
        <div>
          <small>Siap Diambil</small>
          <strong>{statistik.siap} Cucian · Siap WA</strong>
        </div>
      </div>

      <form className="pos-grid" onSubmit={simpan}>
        <div>
          <div className="card pos-customer">
            <div>
              <label htmlFor="nama">Nama Pelanggan</label>
              <input
                id="nama"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="phone">Nomor WhatsApp</label>
              <input
                id="phone"
                type="tel"
                placeholder="08xxxxxxxxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="row spread">
            <h2>Pilih Layanan Utama</h2>
            <span className="muted small">Harga dihitung otomatis</span>
          </div>
          {services.length === 0 && (
            <p className="muted">Belum ada layanan aktif. Tambahkan dulu di Pengaturan.</p>
          )}
          <div className="pos-services">
            {services.slice(0, 3).map((s) => (
              <div className="pos-service" key={s.id}>
                <div className="pos-service-img" aria-hidden="true">
                  🧺
                </div>
                <strong>{s.name}</strong>
                <span className="pos-price">
                  {rupiah(Number(s.price))} / {s.unit}
                </span>
                <div className="pos-qty">
                  <button type="button" onClick={() => ubahQty(s.id, -0.5)}>
                    −
                  </button>
                  <span>
                    {qty[s.id] ?? 0} {s.unit}
                  </span>
                  <button type="button" className="pos-plus" onClick={() => ubahQty(s.id, 0.5)}>
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>

          {services.length > 3 && (
            <div className="card">
              <small className="muted">Layanan Tambahan</small>
              {services.slice(3).map((s) => (
                <div className="row spread" key={s.id} style={{ marginTop: 10 }}>
                  <div>
                    <strong>{s.name}</strong>
                    <div className="pos-price">
                      {rupiah(Number(s.price))} / {s.unit}
                    </div>
                  </div>
                  <div className="pos-qty">
                    <button type="button" onClick={() => ubahQty(s.id, -0.5)}>
                      −
                    </button>
                    <span>
                      {qty[s.id] ?? 0} {s.unit}
                    </span>
                    <button type="button" className="pos-plus" onClick={() => ubahQty(s.id, 0.5)}>
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="card pos-customer">
            <div>
              <label htmlFor="estimasi">Perkiraan selesai</label>
              <input
                id="estimasi"
                type="date"
                value={estimasi}
                onChange={(e) => setEstimasi(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="bayar">Status pembayaran</label>
              <select
                id="bayar"
                value={bayar}
                onChange={(e) => setBayar(e.target.value as PaymentStatus)}
              >
                <option value="belum_lunas">Belum lunas</option>
                <option value="lunas">Lunas</option>
              </select>
            </div>
          </div>
        </div>

        <aside className="pos-nota">
          <div className="pos-nota-head">
            <div className="row spread">
              <small>NOTA DIGITAL OTOMATIS</small>
              <span className="badge">{sukses ? sukses.orderNumber : "BARU"}</span>
            </div>
            <small>Total Tagihan</small>
            <div className="pos-total">{rupiah(total)}</div>
            <small>
              {nama || "Pelanggan"} · {phone || "-"}
            </small>
          </div>
          <div className="pos-nota-body">
            {items.length === 0 && <p className="muted small">Belum ada layanan dipilih.</p>}
            {items.map((i) => (
              <div className="row spread" key={i.service_id}>
                <div>
                  <strong>{i.service_name}</strong>
                  <div className="muted small">
                    {i.qty} {i.unit} × {rupiah(i.price)}
                  </div>
                </div>
                <strong>{rupiah(i.subtotal)}</strong>
              </div>
            ))}
            {error && <div className="error">{error}</div>}
            {!sukses ? (
              <button className="btn btn-block" disabled={loading}>
                {loading ? "Menyimpan..." : "☁ Simpan ke Supabase & Buat Nota"}
              </button>
            ) : (
              <>
                <div className="success">Order {sukses.orderNumber} tersimpan.</div>
                <a
                  className="btn btn-wa btn-block"
                  href={linkWa(phone, notaPesan)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Kirim WA
                </a>
                <a className="btn btn-ghost btn-block" href={`/nota/${sukses.token}`}>
                  Cetak Arsip
                </a>
                <button
                  type="button"
                  className="btn btn-ghost btn-block"
                  onClick={() => {
                    setSukses(null);
                    setNama("");
                    setPhone("");
                    setQty({});
                    setCatatan("");
                    setBayar("belum_lunas");
                  }}
                >
                  Input Order Lain
                </button>
              </>
            )}
          </div>
        </aside>
      </form>

      <h2>
        Antrean <span className="pos-accent">Status Cucian</span>
      </h2>
      <p className="muted small">
        Ubah status cucian (Proses, Selesai, Diambil) dan kabari pelanggan lewat WhatsApp.
      </p>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Kode Nota</th>
              <th>Pelanggan</th>
              <th>Total</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {antrean.map((o) => (
              <tr key={o.id}>
                <td>{o.order_number}</td>
                <td>
                  <strong>{o.customers?.name ?? "-"}</strong>
                </td>
                <td>{rupiah(Number(o.total))}</td>
                <td>
                  <span className={`badge badge-${o.status}`}>{STATUS_LABEL[o.status]}</span>
                </td>
                <td>
                  <a
                    className="btn btn-wa btn-small"
                    href={linkWa(
                      o.customers?.phone ?? "",
                      `Halo ${o.customers?.name ?? ""}, cucian Anda (${o.order_number}) statusnya: ${STATUS_LABEL[o.status]}. Nota: ${typeof window !== "undefined" ? window.location.origin : ""}/nota/${o.public_token}`
                    )}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Kabari WA
                  </a>
                </td>
              </tr>
            ))}
            {antrean.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  Belum ada antrean cucian.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          style={{ marginTop: 12 }}
          onClick={() => router.push("/order")}
        >
          Lihat Semua Status Cucian
        </button>
      </div>
    </Shell>
  );
}
