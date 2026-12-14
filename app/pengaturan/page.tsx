"use client";

import { useCallback, useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { useAuth } from "@/lib/useAuth";
import { supabase } from "@/lib/supabase";
import { rupiah } from "@/lib/format";
import type { Service } from "@/lib/types";

export default function Pengaturan() {
  const auth = useAuth();
  const [namaLaundry, setNamaLaundry] = useState("");
  const [phoneLaundry, setPhoneLaundry] = useState("");
  const [alamatLaundry, setAlamatLaundry] = useState("");
  const [services, setServices] = useState<Service[]>([]);
  const [baru, setBaru] = useState({ name: "", unit: "kg", price: "" });
  const [pesan, setPesan] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (auth.laundry) {
      setNamaLaundry(auth.laundry.name);
      setPhoneLaundry(auth.laundry.phone);
      setAlamatLaundry(auth.laundry.address);
    }
  }, [auth.laundry]);

  const muatLayanan = useCallback(async () => {
    if (!supabase || !auth.profile) return;
    const { data } = await supabase
      .from("services")
      .select("*")
      .eq("laundry_id", auth.profile.laundry_id)
      .order("sort_order");
    setServices((data as Service[]) ?? []);
  }, [auth.profile]);

  useEffect(() => {
    muatLayanan();
  }, [muatLayanan]);

  async function simpanLaundry(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !auth.profile) return;
    const { error } = await supabase
      .from("laundries")
      .update({
        name: namaLaundry.trim(),
        phone: phoneLaundry.trim(),
        address: alamatLaundry.trim(),
      })
      .eq("id", auth.profile.laundry_id);
    if (error) setError(error.message);
    else setPesan("Data laundry tersimpan. Muat ulang halaman untuk melihat nama baru.");
  }

  async function simpanLayanan(svc: Service) {
    if (!supabase) return;
    const { error } = await supabase
      .from("services")
      .update({
        name: svc.name,
        unit: svc.unit,
        price: Number(svc.price),
        is_active: svc.is_active,
      })
      .eq("id", svc.id);
    if (error) setError(error.message);
    else setPesan(`Layanan "${svc.name}" tersimpan.`);
  }

  async function tambahLayanan(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !auth.profile) return;
    const { error } = await supabase.from("services").insert({
      laundry_id: auth.profile.laundry_id,
      name: baru.name.trim(),
      unit: baru.unit,
      price: parseFloat(baru.price) || 0,
      sort_order: services.length + 1,
    });
    if (error) setError(error.message);
    else {
      setBaru({ name: "", unit: "kg", price: "" });
      setPesan("Layanan baru ditambahkan.");
      muatLayanan();
    }
  }

  function ubahBaris(id: string, patch: Partial<Service>) {
    setServices(services.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  return (
    <Shell auth={auth}>
      <h1>Pengaturan</h1>
      {pesan && <div className="success">{pesan}</div>}
      {error && <div className="error">{error}</div>}

      <form className="card" onSubmit={simpanLaundry}>
        <h3>Data Laundry</h3>
        <label htmlFor="namaLaundry">Nama laundry</label>
        <input
          id="namaLaundry"
          value={namaLaundry}
          onChange={(e) => setNamaLaundry(e.target.value)}
          required
        />
        <label htmlFor="phoneLaundry">Nomor WhatsApp laundry</label>
        <input
          id="phoneLaundry"
          type="tel"
          value={phoneLaundry}
          onChange={(e) => setPhoneLaundry(e.target.value)}
        />
        <label htmlFor="alamatLaundry">Alamat</label>
        <input
          id="alamatLaundry"
          value={alamatLaundry}
          onChange={(e) => setAlamatLaundry(e.target.value)}
        />
        <button className="btn btn-block">Simpan Data Laundry</button>
      </form>

      <div className="card">
        <h3>Layanan &amp; Harga</h3>
        <p className="muted small">
          Harga di bawah ini awalnya contoh. Ganti sesuai harga asli laundry,
          lalu klik Simpan pada barisnya.
        </p>
        {services.map((svc) => (
          <div
            key={svc.id}
            style={{ borderBottom: "1px solid #e2e8f0", paddingBottom: 14 }}
          >
            <label>Nama layanan</label>
            <input
              value={svc.name}
              onChange={(e) => ubahBaris(svc.id, { name: e.target.value })}
            />
            <div className="grid grid-2">
              <div>
                <label>Satuan</label>
                <select
                  value={svc.unit}
                  onChange={(e) =>
                    ubahBaris(svc.id, {
                      unit: e.target.value as Service["unit"],
                    })
                  }
                >
                  <option value="kg">per kg</option>
                  <option value="pcs">per pcs</option>
                </select>
              </div>
              <div>
                <label>Harga (Rp)</label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={svc.price}
                  onChange={(e) =>
                    ubahBaris(svc.id, { price: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              <span className="muted small">
                {rupiah(Number(svc.price))}/{svc.unit}
              </span>
              <label
                style={{ margin: 0, fontWeight: 400 }}
                className="row"
              >
                <input
                  type="checkbox"
                  style={{ width: "auto" }}
                  checked={svc.is_active}
                  onChange={(e) =>
                    ubahBaris(svc.id, { is_active: e.target.checked })
                  }
                />
                Aktif
              </label>
              <button
                className="btn btn-ghost btn-small"
                onClick={() => simpanLayanan(svc)}
              >
                Simpan
              </button>
            </div>
          </div>
        ))}
      </div>

      <form className="card" onSubmit={tambahLayanan}>
        <h3>Tambah Layanan</h3>
        <label htmlFor="baruNama">Nama layanan</label>
        <input
          id="baruNama"
          value={baru.name}
          onChange={(e) => setBaru({ ...baru, name: e.target.value })}
          required
        />
        <div className="grid grid-2">
          <div>
            <label htmlFor="baruUnit">Satuan</label>
            <select
              id="baruUnit"
              value={baru.unit}
              onChange={(e) => setBaru({ ...baru, unit: e.target.value })}
            >
              <option value="kg">per kg</option>
              <option value="pcs">per pcs</option>
            </select>
          </div>
          <div>
            <label htmlFor="baruHarga">Harga (Rp)</label>
            <input
              id="baruHarga"
              type="number"
              min="0"
              step="500"
              value={baru.price}
              onChange={(e) => setBaru({ ...baru, price: e.target.value })}
              required
            />
          </div>
        </div>
        <button className="btn btn-block">Tambah Layanan</button>
      </form>
    </Shell>
  );
}
