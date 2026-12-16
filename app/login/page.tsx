"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { SetupNotice } from "@/components/Shell";
import LaundryLogo from "@/components/LaundryLogo";
import {
  DEFAULT_LAUNDRY_CONFIG,
  loadCachedPublicBrand,
  type CachedPublicBrand,
} from "@/lib/config";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [brand, setBrand] = useState<CachedPublicBrand>({
    name: DEFAULT_LAUNDRY_CONFIG.name,
    code: DEFAULT_LAUNDRY_CONFIG.code,
    logo_url: DEFAULT_LAUNDRY_CONFIG.logo_url,
  });

  useEffect(() => {
    setBrand(loadCachedPublicBrand());
  }, []);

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
    <div className="st-login-page">
      <main className="st-login-hero">
        <img
          src="/images/latar-login.png"
          alt="Deretan mesin cuci laundry modern"
          className="st-login-bg"
        />
        <div aria-hidden="true" className="st-login-scrim" />

        <div className="st-login-inner">
          <section className="st-login-copy">
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <LaundryLogo
                src={brand.logo_url}
                alt={`Logo ${brand.name}`}
                size={44}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span
                  style={{
                    fontFamily: "var(--st-font-display)",
                    fontSize: 18,
                    fontWeight: 700,
                    color: "#ffffff",
                  }}
                >
                  {brand.name}
                </span>
                <span className="st-login-badge" style={{ padding: "2px 10px", fontSize: 10 }}>
                  SISTEM KASIR LAUNDRY
                </span>
              </div>
            </div>
            <h1 className="st-login-h1">
              Kelola Kasir Laundry
              <br />
              <span>Lebih Cepat &amp; Otomatis</span>
            </h1>
            <p className="st-login-lead">
              Input order dengan harga otomatis, simpan ke Supabase, buat nota
              digital berkode acak, dan kabari pelanggan langsung lewat
              WhatsApp.
            </p>
          </section>

          <div className="st-login-card-wrap">
            <form className="st-login-card" onSubmit={masuk}>
              <div className="st-login-card-head">
                <span className="st-login-card-title">
                  Masuk ke Meja Kasir
                </span>
                <span className="st-login-card-tag">Akses Kasir</span>
              </div>

              <div className="st-login-fields">
                <label className="st-login-field" htmlFor="email">
                  <span className="st-login-field-label">Email / ID Kasir</span>
                  <input
                    id="email"
                    type="email"
                    autoComplete="username"
                    placeholder="kasir@laundry.id"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="st-login-input"
                    required
                  />
                </label>

                <label className="st-login-field" htmlFor="password">
                  <span className="st-login-field-label">PIN / Kata Sandi</span>
                  <div className="st-login-input-row">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="st-login-input st-login-input-mono"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={
                        showPassword
                          ? "Sembunyikan kata sandi"
                          : "Tampilkan kata sandi"
                      }
                      className="st-eye-btn"
                    >
                      <span
                        className="material-symbols-outlined"
                        aria-hidden="true"
                      >
                        {showPassword ? "visibility_off" : "visibility"}
                      </span>
                    </button>
                  </div>
                </label>
              </div>

              {error && (
                <div className="st-login-error" role="alert">
                  <span
                    className="material-symbols-outlined"
                    style={{ fontSize: 18, flexShrink: 0 }}
                    aria-hidden="true"
                  >
                    error
                  </span>
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                className="st-login-submit"
                disabled={loading}
              >
                <span
                  className="material-symbols-outlined"
                  style={{ fontSize: 18 }}
                  aria-hidden="true"
                >
                  login
                </span>
                <span>
                  {loading ? "Memproses..." : "Masuk ke Sistem Kasir"}
                </span>
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
