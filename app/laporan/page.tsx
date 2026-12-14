"use client";

import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { useAuth } from "@/lib/useAuth";
import { supabase } from "@/lib/supabase";
import { hariIni, rupiah, tambahHari, tanggalWaktu } from "@/lib/format";
import { STATUS_LABEL, type Order } from "@/lib/types";

export default function Laporan() {
  const auth = useAuth();
  const [tanggalDipilih, setTanggalDipilih] = useState(hariIni());
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    if (!supabase || !auth.profile) return;
    supabase
      .from("orders")
      .select("*, customers(name, phone)")
      .eq("laundry_id", auth.profile.laundry_id)
      .gte("created_at", tanggalDipilih + "T00:00:00")
      .lt("created_at", tambahHari(tanggalDipilih, 1) + "T00:00:00")
      .order("created_at", { ascending: true })
      .then(({ data }) => setOrders((data as Order[]) ?? []));
  }, [auth.profile, tanggalDipilih]);

  const omzet = orders.reduce((s, o) => s + Number(o.total), 0);
  const lunas = orders.filter((o) => o.payment_status === "lunas");
  const belum = orders.filter((o) => o.payment_status === "belum_lunas");
  const totalLunas = lunas.reduce((s, o) => s + Number(o.total), 0);
  const totalBelum = belum.reduce((s, o) => s + Number(o.total), 0);

  return (
    <Shell auth={auth}>
      <h1>Laporan Harian</h1>
      <div className="card">
        <label htmlFor="tgl">Tanggal</label>
        <input
          id="tgl"
          type="date"
          value={tanggalDipilih}
          onChange={(e) => setTanggalDipilih(e.target.value)}
          style={{ maxWidth: 240 }}
        />
      </div>

      <div className="grid grid-3">
        <div className="card">
          <div className="stat-label">Jumlah order</div>
          <div className="stat-value">{orders.length}</div>
        </div>
        <div className="card">
          <div className="stat-label">Omzet</div>
          <div className="stat-value">{rupiah(omzet)}</div>
          <div className="muted small">Sudah lunas: {rupiah(totalLunas)}</div>
        </div>
        <div className="card">
          <div className="stat-label">Belum lunas</div>
          <div className="stat-value">{rupiah(totalBelum)}</div>
          <div className="muted small">{belum.length} order</div>
        </div>
      </div>

      <div className="card">
        <h3>Rincian order</h3>
        {orders.length === 0 ? (
          <p className="muted">Tidak ada order pada tanggal ini.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Pelanggan</th>
                <th>Status</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>
                    {o.order_number}
                    <div className="muted small">
                      {tanggalWaktu(o.created_at)}
                    </div>
                  </td>
                  <td>{o.customers?.name ?? "-"}</td>
                  <td>
                    {STATUS_LABEL[o.status]}
                    <div className="muted small">
                      {o.payment_status === "lunas" ? "Lunas" : "Belum lunas"}
                    </div>
                  </td>
                  <td className="num">{rupiah(Number(o.total))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Shell>
  );
}
