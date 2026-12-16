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
    router.replace("/");
  }

  return (
    <div className="landing">
      <header className="landing-nav">
        <div className="landing-brand">LaundryKu</div>
        <div className="landing-nav-note">Sistem kasir laundry</div>
      </header>
      <main className="landing-main">
        <section className="landing-hero">
          <p className="landing-eyebrow">Bersih, rapi, terpantau</p>
          <h1>Cucian bersih sampai ke tangan pelanggan.</h1>
          <p className="landing-lead">
            Catat order, pantau status cucian, dan kirim nota digital lewat
            WhatsApp dari satu tempat.
          </p>
          <div className="landing-services">
            <div className="landing-service">
              <strong>Cuci Kiloan</strong>
              <span>Cepat untuk cucian harian</span>
            </div>
            <div className="landing-service">
              <strong>Cuci + Setrika</strong>
              <span>Bersih dan siap pakai</span>
            </div>
            <div className="landing-service">
              <strong>Setrika Saja</strong>
              <span>Rapi tanpa menunggu lama</span>
            </div>
          </div>
          <ol className="landing-steps">
            <li>Pelanggan menitipkan cucian</li>
            <li>Kasir mencatat order dan pembayaran</li>
            <li>Status berubah sampai cucian diambil</li>
          </ol>
        </section>
        <section className="landing-login">
          <div className="logo">LaundryKu</div>
          <p className="logo-sub">Masuk sebagai kasir</p>
          <form className="card" onSubmit={masuk}>
        <label htmlFor="email">Email kasir</label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <label htmlFor="password">Kata sandi</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {error && <div className="error">{error}</div>}
            <button className="btn btn-block" disabled={loading}>
              {loading ? "Memproses..." : "Masuk"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
