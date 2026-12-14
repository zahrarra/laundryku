"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import { useAuth } from "@/lib/useAuth";
import { supabase } from "@/lib/supabase";
import { hariIni, rupiah } from "@/lib/format";
import type { Order } from "@/lib/types";

export default function Beranda() {
  const auth = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    if (!supabase || !auth.profile) return;
    supabase
      .from("orders")
      .select("*")
      .eq("laundry_id", auth.profile.laundry_id)
      .gte("created_at", hariIni() + "T00:00:00")
      .order("created_at", { ascending: false })
      .then(({ data }) => setOrders((data as Order[]) ?? []));
  }, [auth.profile]);

  const omzet = orders.reduce((s, o) => s + Number(o.total), 0);
  const belumLunas = orders.filter((o) => o.payment_status === "belum_lunas");
  const aktif = orders.filter((o) => o.status !== "diambil").length;

  return (
    <Shell auth={auth}>
      <h1>Beranda</h1>
      <div className="grid grid-3">
        <div className="card">
          <div className="stat-label">Order hari ini</div>
          <div className="stat-value">{orders.length}</div>
        </div>
        <div className="card">
          <div className="stat-label">Omzet hari ini</div>
          <div className="stat-value">{rupiah(omzet)}</div>
        </div>
        <div className="card">
          <div className="stat-label">Belum diambil</div>
          <div className="stat-value">{aktif}</div>
        </div>
      </div>

      <div className="card">
        <div className="row spread">
          <div>
            <strong>Belum lunas hari ini:</strong> {belumLunas.length} order (
            {rupiah(belumLunas.reduce((s, o) => s + Number(o.total), 0))})
          </div>
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <Link className="btn" href="/order/baru">
            + Order Baru
          </Link>
          <Link className="btn btn-ghost" href="/order">
            Lihat Daftar Order
          </Link>
        </div>
      </div>
    </Shell>
  );
}
