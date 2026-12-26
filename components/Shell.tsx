"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import type { AuthState } from "@/lib/useAuth";
import { resolveLaundryIdentity } from "@/lib/config";
import LaundryLogo from "@/components/LaundryLogo";

const MENU = [
  { href: "/", label: "Beranda", mobileLabel: "Beranda", icon: "home" },
  {
    href: "/order/baru",
    label: "Input Order",
    mobileLabel: "Order",
    icon: "add_circle",
  },
  {
    href: "/katalog",
    label: "Katalog Layanan",
    mobileLabel: "Katalog",
    icon: "category",
  },
  {
    href: "/order",
    label: "Status Cucian",
    mobileLabel: "Status",
    icon: "local_laundry_service",
  },
  {
    href: "/laporan",
    label: "Laporan Harian",
    mobileLabel: "Laporan",
    icon: "assessment",
  },
  {
    href: "/pengaturan",
    label: "Pengaturan",
    mobileLabel: "Atur",
    icon: "settings",
  },
];

const MOBILE_MENU = MENU.filter((m) => m.href !== "/");

export function SetupNotice() {
  return (
    <main className="st-page-container">
      <div className="st-card">
        <h1 className="st-page-title">Pengaturan belum selesai</h1>
        <p className="st-page-subtitle">
          Aplikasi belum terhubung ke Supabase. Isi dua variabel ini di file{" "}
          <code>.env.local</code> (atau di pengaturan hosting):
        </p>
        <pre className="codeblock">
          NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co{"\n"}
          NEXT_PUBLIC_SUPABASE_ANON_KEY=anon-public-key
        </pre>
        <p className="st-page-subtitle">
          Nilainya ada di dashboard Supabase, menu Project Settings, bagian API.
          Panduan lengkapnya ada di README.
        </p>
      </div>
    </main>
  );
}

export default function Shell({
  auth,
  fullBleed = false,
  children,
}: {
  auth: AuthState;
  fullBleed?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  if (!auth.configured) return <SetupNotice />;
  if (auth.loading) {
    return (
      <main className="st-page-container">
        <div
          className="st-card"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            padding: "28px 18px",
            textAlign: "center",
          }}
        >
          <div className="st-splash-progress" style={{ width: 96 }}>
            <div className="st-splash-progress-bar" />
          </div>
          <p className="st-section-hint" style={{ margin: 0 }}>
            Memuat data kasir...
          </p>
        </div>
      </main>
    );
  }
  if (auth.error || !auth.profile) {
    return (
      <main className="st-page-container">
        <div className="st-card">
          <h1 className="st-page-title">Belum bisa masuk</h1>
          <p className="st-page-subtitle">{auth.error}</p>
          <button
            className="st-btn-soft"
            style={{ width: "auto", marginTop: 12 }}
            onClick={async () => {
              await supabase?.auth.signOut();
              router.replace("/login");
            }}
          >
            Keluar
          </button>
        </div>
      </main>
    );
  }

  const identity = resolveLaundryIdentity(auth.laundry);

  return (
    <>
      <header className="st-header no-print">
        <div className="st-header-inner">
          <Link href="/" className="st-brand" title="Ke Beranda">
            <LaundryLogo
              src={identity.logo_url}
              alt={identity.name}
              size={38}
            />
            <div className="st-brand-text">
              <span className="st-brand-name">{identity.name}</span>
              <span className="st-brand-sub">Kasir Modern</span>
            </div>
          </Link>

          <nav aria-label="Navigasi kasir" className="st-nav">
            {MENU.map((m) => {
              const isActive = (pathname || "").replace(/\/$/, "") === m.href;
              return (
                <Link
                  key={m.href}
                  href={m.href}
                  aria-current={isActive ? "page" : undefined}
                  className={isActive ? "st-nav-link active" : "st-nav-link"}
                >
                  {m.label}
                </Link>
              );
            })}
          </nav>

          <div className="st-header-actions">
            <span className="st-supabase-pill">
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 15 }}
                aria-hidden="true"
              >
                cloud_done
              </span>
              <span>Supabase Aktif</span>
            </span>
            <button
              type="button"
              className="st-cashier-btn"
              title="Klik untuk keluar"
              onClick={async () => {
                await supabase?.auth.signOut();
                router.replace("/login");
              }}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 16 }}
                aria-hidden="true"
              >
                person
              </span>
              <span className="st-cashier-name">{auth.profile.name}</span>
              <span className="st-cashier-sep">·</span>
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {fullBleed ? (
        <div className="st-shell-full">{children}</div>
      ) : (
        <div className="st-page-bg">
          <main className="st-page-container">{children}</main>
        </div>
      )}

      <nav aria-label="Navigasi mobile" className="st-bottom-nav no-print">
        {MOBILE_MENU.map((m) => {
          const isActive = (pathname || "").replace(/\/$/, "") === m.href;
          return (
            <Link
              key={m.href}
              href={m.href}
              aria-current={isActive ? "page" : undefined}
              className={
                isActive ? "st-bottom-link active" : "st-bottom-link"
              }
            >
              <span
                className="material-symbols-outlined st-bottom-icon"
                aria-hidden="true"
              >
                {m.icon}
              </span>
              <span>{m.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
