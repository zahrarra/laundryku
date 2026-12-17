"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import LaundryLogo from "@/components/LaundryLogo";
import {
  DEFAULT_LAUNDRY_CONFIG,
  loadCachedPublicBrand,
  type CachedPublicBrand,
} from "@/lib/config";

const SPLASH_SESSION_KEY = "kk_splash_done";
const MIN_SPLASH_MS = 1050;
const MAX_AUTH_WAIT_MS = 2200;
const EXIT_FADE_MS = 260;

declare global {
  interface Window {
    __kkAuthPending?: boolean;
  }
}

export default function SplashScreen() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<"visible" | "exiting" | "done">("visible");
  const [brand, setBrand] = useState<CachedPublicBrand | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const alreadyShown =
      window.sessionStorage.getItem(SPLASH_SESSION_KEY) === "1";
    const isPublicNota = Boolean(pathname && pathname.startsWith("/nota/"));

    if (alreadyShown || isPublicNota) {
      setPhase("done");
      return;
    }

    setBrand(loadCachedPublicBrand());

    const startTime = performance.now();
    let exitTimer: ReturnType<typeof setTimeout> | null = null;
    let doneTimer: ReturnType<typeof setTimeout> | null = null;
    let maxTimer: ReturnType<typeof setTimeout> | null = null;
    let closing = false;

    const beginExit = () => {
      if (closing) return;
      closing = true;
      try {
        window.sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
      } catch {
        // Abaikan bila sessionStorage dibatasi
      }
      setPhase("exiting");
      doneTimer = setTimeout(() => {
        setPhase("done");
      }, EXIT_FADE_MS);
    };

    const tryComplete = () => {
      if (closing) return;
      const elapsed = performance.now() - startTime;
      const remaining = Math.max(0, MIN_SPLASH_MS - elapsed);

      if (!window.__kkAuthPending) {
        if (exitTimer) clearTimeout(exitTimer);
        exitTimer = setTimeout(beginExit, remaining);
      }
    };

    const onAuthSettled = () => {
      tryComplete();
    };

    window.addEventListener("kk-auth-settled", onAuthSettled);

    // Cek awal setelah jeda minimum (jika rute tidak memakai useAuth seperti /login)
    exitTimer = setTimeout(() => {
      if (!window.__kkAuthPending) {
        beginExit();
      }
    }, MIN_SPLASH_MS);

    // Batas maksimum agar tidak pernah menunda aplikasi saat jaringan lambat
    maxTimer = setTimeout(() => {
      beginExit();
    }, MAX_AUTH_WAIT_MS);

    return () => {
      window.removeEventListener("kk-auth-settled", onAuthSettled);
      if (exitTimer) clearTimeout(exitTimer);
      if (doneTimer) clearTimeout(doneTimer);
      if (maxTimer) clearTimeout(maxTimer);
    };
  }, [pathname]);

  if (phase === "done") return null;

  const activeOutletName = brand?.name || DEFAULT_LAUNDRY_CONFIG.name;

  return (
    <div
      className={
        phase === "exiting"
          ? "st-splash-overlay is-exiting no-print"
          : "st-splash-overlay no-print"
      }
      role="status"
      aria-live="polite"
      aria-label="Memuat KilauKasir"
      aria-hidden={phase === "exiting"}
    >
      {/* Subtle Top-Left Sky-Blue Glow & Soft Ambient Halo */}
      <div className="st-splash-glow-tl" aria-hidden="true" />
      <div className="st-splash-glow-br" aria-hidden="true" />

      <main className="st-splash-main">
        <div className="st-splash-hero-cluster">
          <div className="st-splash-glow-center" aria-hidden="true" />

          {/* Ilustrasi Vektor Native KilauKasir (Mesin Cuci, Keranjang, Busa Sabun & Kilau) */}
          <div className="st-splash-illus" aria-hidden="true">
            <svg
              viewBox="0 0 280 230"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="st-splash-svg"
            >
              {/* Ground soft shadow */}
              <ellipse
                cx="140"
                cy="206"
                rx="98"
                ry="10"
                fill="#D3E4FE"
                opacity="0.7"
              />

              {/* Floating Bubbles & Sparkles */}
              <g className="st-splash-bubbles">
                <circle
                  cx="42"
                  cy="126"
                  r="6"
                  fill="#E0F2FE"
                  stroke="#1E40AF"
                  strokeWidth="2"
                />
                <circle cx="30" cy="144" r="3" fill="#93C5FD" />
                <circle
                  cx="54"
                  cy="148"
                  r="4"
                  fill="#FFFFFF"
                  stroke="#2563EB"
                  strokeWidth="1.6"
                />
                <circle
                  cx="228"
                  cy="94"
                  r="5.5"
                  fill="#E0F2FE"
                  stroke="#1E40AF"
                  strokeWidth="1.8"
                />
                <circle cx="242" cy="126" r="3.2" fill="#93C5FD" />
                {/* 4-point sparkles */}
                <path
                  d="M214 66 L216.5 73 L223.5 75.5 L216.5 78 L214 85 L211.5 78 L204.5 75.5 L211.5 73 Z"
                  fill="#60A5FA"
                />
                <path
                  d="M46 90 L47.8 95 L52.8 96.8 L47.8 98.6 L46 103.6 L44.2 98.6 L39.2 96.8 L44.2 95 Z"
                  fill="#93C5FD"
                />
              </g>

              {/* Mesin Cuci Modern (Miring Ringan Sesuai Referensi) */}
              <g transform="translate(128 118) rotate(-10) translate(-128 -118)">
                {/* Sisi samping 3D mesin cuci */}
                <path
                  d="M66 50 L82 40 L82 182 L66 176 Z"
                  fill="#1D4ED8"
                  stroke="#0B2D61"
                  strokeWidth="3.2"
                  strokeLinejoin="round"
                />
                {/* Badan utama mesin cuci */}
                <rect
                  x="80"
                  y="38"
                  width="106"
                  height="144"
                  rx="14"
                  fill="#BAE6FD"
                  stroke="#0B2D61"
                  strokeWidth="3.2"
                />
                {/* Panel kontrol atas */}
                <path
                  d="M80 52 C80 44.2 86.2 38 94 38 L172 38 C179.8 38 186 44.2 186 52 L186 70 L80 70 Z"
                  fill="#2563EB"
                  stroke="#0B2D61"
                  strokeWidth="3.2"
                />
                {/* Laci deterjen */}
                <rect
                  x="90"
                  y="47"
                  width="26"
                  height="12"
                  rx="4"
                  fill="#1D4ED8"
                  stroke="#0B2D61"
                  strokeWidth="2.2"
                />
                {/* Tombol indikator */}
                <rect
                  x="126"
                  y="48"
                  width="8"
                  height="5"
                  rx="2.5"
                  fill="#93C5FD"
                  stroke="#0B2D61"
                  strokeWidth="1.6"
                />
                <rect
                  x="138"
                  y="48"
                  width="8"
                  height="5"
                  rx="2.5"
                  fill="#93C5FD"
                  stroke="#0B2D61"
                  strokeWidth="1.6"
                />
                <rect
                  x="126"
                  y="57"
                  width="8"
                  height="5"
                  rx="2.5"
                  fill="#93C5FD"
                  stroke="#0B2D61"
                  strokeWidth="1.6"
                />
                <rect
                  x="138"
                  y="57"
                  width="8"
                  height="5"
                  rx="2.5"
                  fill="#86EFAC"
                  stroke="#0B2D61"
                  strokeWidth="1.6"
                />
                {/* Knob putar kanan */}
                <circle
                  cx="166"
                  cy="54"
                  r="9.5"
                  fill="#60A5FA"
                  stroke="#0B2D61"
                  strokeWidth="2.4"
                />
                <line
                  x1="166"
                  y1="54"
                  x2="171"
                  y2="49"
                  stroke="#0B2D61"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />

                {/* Ring Luar Pintu Drum */}
                <circle
                  cx="133"
                  cy="122"
                  r="38"
                  fill="#3B82F6"
                  stroke="#0B2D61"
                  strokeWidth="3.2"
                />
                {/* Kaca Dalam Drum */}
                <circle
                  cx="133"
                  cy="122"
                  r="29"
                  fill="#EFF6FF"
                  stroke="#0B2D61"
                  strokeWidth="2.6"
                />
                {/* Air & Busa di Dalam Drum */}
                <clipPath id="kk-drum-clip">
                  <circle cx="133" cy="122" r="27.5" />
                </clipPath>
                <g clipPath="url(#kk-drum-clip)">
                  <g className="st-splash-wave">
                    <path
                      d="M95 123 Q112 115 128 123 T162 123 T196 123 L196 160 L95 160 Z"
                      fill="#60A5FA"
                    />
                    <path
                      d="M95 128 Q115 121 135 128 T175 128 L175 160 L95 160 Z"
                      fill="#38BDF8"
                      opacity="0.7"
                    />
                    <circle cx="122" cy="133" r="3" fill="#FFFFFF" opacity="0.85" />
                    <circle cx="143" cy="137" r="2.2" fill="#FFFFFF" opacity="0.85" />
                    <circle cx="131" cy="142" r="2" fill="#E0F2FE" />
                  </g>
                  {/* Kilau kaca diagonal */}
                  <path
                    d="M114 96 L124 96 L108 134 L102 128 Z"
                    fill="#FFFFFF"
                    opacity="0.55"
                  />
                  <path
                    d="M128 96 L133 96 L118 130 L114 128 Z"
                    fill="#FFFFFF"
                    opacity="0.35"
                  />
                </g>
                {/* Gagang pintu drum */}
                <path
                  d="M159 112 C164 116 164 128 159 132 L154 129 C157 125 157 119 154 115 Z"
                  fill="#1D4ED8"
                  stroke="#0B2D61"
                  strokeWidth="2"
                />
              </g>

              {/* Keranjang Baju Lipat di Samping Kanan */}
              <g>
                {/* Pakaian terlipat di atas keranjang */}
                <path
                  d="M174 150 C174 142 184 139 196 139 C206 139 216 144 218 152 Z"
                  fill="#FDE047"
                  stroke="#0B2D61"
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                />
                <rect
                  x="166"
                  y="148"
                  width="34"
                  height="9"
                  rx="4.5"
                  fill="#F43F5E"
                  stroke="#0B2D61"
                  strokeWidth="2.4"
                />
                <rect
                  x="169"
                  y="156"
                  width="31"
                  height="8"
                  rx="4"
                  fill="#FACC15"
                  stroke="#0B2D61"
                  strokeWidth="2.4"
                />
                <path
                  d="M196 151 C212 151 224 156 226 171 L217 174 C215 166 208 162 197 162 Z"
                  fill="#22C55E"
                  stroke="#0B2D61"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                {/* Badan keranjang anyaman */}
                <path
                  d="M161 163 L218 163 L212 194 C211 198 207 200 203 200 L176 200 C172 200 168 198 167 194 Z"
                  fill="#B45309"
                  stroke="#0B2D61"
                  strokeWidth="2.8"
                  strokeLinejoin="round"
                />
                {/* Garis anyaman keranjang */}
                <line
                  x1="165"
                  y1="175"
                  x2="215"
                  y2="175"
                  stroke="#78350F"
                  strokeWidth="2"
                />
                <line
                  x1="167"
                  y1="186"
                  x2="213"
                  y2="186"
                  stroke="#78350F"
                  strokeWidth="2"
                />
                <line
                  x1="179"
                  y1="166"
                  x2="181"
                  y2="198"
                  stroke="#78350F"
                  strokeWidth="2"
                />
                <line
                  x1="190"
                  y1="166"
                  x2="190"
                  y2="198"
                  stroke="#78350F"
                  strokeWidth="2"
                />
                <line
                  x1="201"
                  y1="166"
                  x2="199"
                  y2="198"
                  stroke="#78350F"
                  strokeWidth="2"
                />
                {/* Bibir keranjang */}
                <rect
                  x="157"
                  y="158"
                  width="65"
                  height="8"
                  rx="4"
                  fill="#D97706"
                  stroke="#0B2D61"
                  strokeWidth="2.6"
                />
              </g>

              {/* Tumpukan Busa Sabun Putih Lembut di Dasar */}
              <path
                d="M52 203 C46 203 44 195 50 191 C49 183 58 178 66 182 C70 174 82 174 88 182 C94 176 106 178 110 186 C118 182 128 184 134 190 C142 184 156 186 162 193 C170 188 182 191 186 196 C194 191 206 192 212 196 C217 186 232 188 234 197 C239 198 240 203 234 203 Z"
                fill="#FFFFFF"
                stroke="#0B2D61"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <path
                d="M58 201 C72 195 96 196 116 200 C145 196 182 197 228 201 Z"
                fill="#DBEAFE"
              />
            </svg>
          </div>

          {/* Identitas Utama KilauKasir */}
          <div className="st-splash-brand-block">
            <h1 className="st-splash-title">
              Kilau<span>Kasir</span>
            </h1>
            <span className="st-splash-subtitle">LAUNDRY POS</span>
          </div>

          {/* Pill Outlet Aktif (Memakai Aset Logo Bulat Dinamis) */}
          {brand && (
            <div className="st-splash-outlet-pill">
              <LaundryLogo
                src={brand.logo_url}
                alt={activeOutletName}
                size={22}
              />
              <span>{activeOutletName}</span>
            </div>
          )}

          {/* Indikator Loading Halus */}
          <div className="st-splash-loader-wrap">
            <div className="st-splash-progress">
              <div className="st-splash-progress-bar" />
            </div>
            <span className="st-splash-loading-text">
              Menyiapkan sistem kasir...
            </span>
          </div>
        </div>
      </main>

      {/* Dekorasi Busa Sabun Bagian Bawah (Vector Native Terinspirasi Referensi Stitch) */}
      <div className="st-splash-foam-bottom" aria-hidden="true">
        <svg
          viewBox="0 0 390 135"
          preserveAspectRatio="none"
          xmlns="http://www.w3.org/2000/svg"
          className="st-splash-foam-svg"
        >
          {/* Floating soap bubbles along bottom wave */}
          <circle
            cx="74"
            cy="88"
            r="6"
            fill="#EFF6FF"
            stroke="#1E3A8A"
            strokeWidth="1.8"
          />
          <circle cx="52" cy="100" r="2.6" fill="#93C5FD" />
          <circle
            cx="188"
            cy="64"
            r="8.5"
            fill="#EFF6FF"
            stroke="#1E3A8A"
            strokeWidth="2"
          />
          <circle
            cx="286"
            cy="42"
            r="5"
            fill="#EFF6FF"
            stroke="#1E3A8A"
            strokeWidth="1.8"
          />
          <circle
            cx="352"
            cy="24"
            r="7"
            fill="#EFF6FF"
            stroke="#1E3A8A"
            strokeWidth="1.8"
          />
          <circle cx="334" cy="14" r="2.4" fill="#1E3A8A" opacity="0.65" />

          {/* Lapisan busa belakang lembut */}
          <path
            d="M40 135 C58 112 90 110 112 120 C128 96 164 94 184 108 C198 84 236 80 256 96 C272 68 308 62 328 74 C342 42 372 34 390 42 L390 135 Z"
            fill="#DCE9FF"
          />
          {/* Lapisan busa utama */}
          <path
            d="M72 135 C86 116 116 114 134 124 C150 98 186 98 206 112 C222 86 258 82 276 96 C294 68 326 62 348 72 C360 46 378 40 390 46 L390 135 Z"
            fill="#EFF6FF"
            stroke="#1E3A8A"
            strokeWidth="2.2"
          />
          {/* Lapisan highlight putih bagian depan */}
          <path
            d="M150 135 C168 118 196 118 214 126 C230 104 264 102 282 114 C302 88 334 86 354 96 C366 76 380 72 390 76 L390 135 Z"
            fill="#FFFFFF"
            stroke="#1E3A8A"
            strokeWidth="2.2"
          />
        </svg>
      </div>
    </div>
  );
}
