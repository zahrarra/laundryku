"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { SetupNotice } from "@/components/Shell";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!supabase) return <SetupNotice />;

  async function masuk(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setLoading(true);
    setError("");
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setLoading(false);
    if (error) {
      setError("Email atau kata sandi salah. Coba periksa lagi.");
      return;
    }
    router.replace("/order/baru");
  }

  return (
    <div className="login-hero">
      <div className="login-hero-inner">
        <section className="login-copy">
          <span className="login-badge">SISTEM KASIR LAUNDRY</span>
          <h1>
            Kelola Kasir Laundry
            <span>Lebih Cepat &amp; Otomatis</span>
          </h1>
          <p>
            Input order dengan harga otomatis, simpan ke Supabase, buat nota
            digital berkode acak, dan kabari pelanggan langsung lewat WhatsApp.
          </p>
        </section>
        <form className="login-card" onSubmit={masuk}>
          <div className="login-card-head">
            <strong>Masuk ke Meja Kasir</strong>
            <span>Akses Kasir</span>
          </div>
          <label htmlFor="email">Email / ID Kasir</label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            placeholder="kasir@laundry.id"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <label htmlFor="password">PIN / Kata Sandi</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {error && <div className="error">{error}</div>}
          <button className="btn btn-block login-btn" disabled={loading}>
            {loading ? "Memproses..." : "→ Masuk ke Sistem Kasir"}
          </button>
        </form>
      </div>
    </div>
  );
}
