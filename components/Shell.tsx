"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import type { AuthState } from "@/lib/useAuth";

const MENU = [
  { href: "/order/baru", label: "Input Order" },
  { href: "/order", label: "Status Cucian" },
  { href: "/", label: "Nota Digital" },
  { href: "/laporan", label: "Laporan Harian" },
  { href: "/pengaturan", label: "Pengaturan" },
];

export function SetupNotice() {
  return (
    <main className="container">
      <div className="card">
        <h1>Pengaturan belum selesai</h1>
        <p>
          Aplikasi belum terhubung ke Supabase. Isi dua variabel ini di file{" "}
          <code>.env.local</code> (atau di pengaturan hosting):
        </p>
        <pre className="codeblock">
          NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co{"\n"}
          NEXT_PUBLIC_SUPABASE_ANON_KEY=anon-public-key
        </pre>
        <p>
          Nilainya ada di dashboard Supabase, menu Project Settings, bagian API.
          Panduan lengkapnya ada di README.
        </p>
      </div>
    </main>
  );
}

export default function Shell({
  auth,
  children,
}: {
  auth: AuthState;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  if (!auth.configured) return <SetupNotice />;
  if (auth.loading) {
    return (
      <main className="container">
        <p>Memuat...</p>
      </main>
    );
  }
  if (auth.error || !auth.profile) {
    return (
      <main className="container">
        <div className="card">
          <h1>Belum bisa masuk</h1>
          <p>{auth.error}</p>
          <button
            className="btn btn-ghost"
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

  return (
    <>
      <header className="topbar no-print">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark">▦</span>
            <strong>LaundryKu</strong>
          </div>
          <nav className="menu">
            {MENU.map((m) => (
              <Link
                key={m.href}
                href={m.href}
                className={pathname === m.href ? "menu-item active" : "menu-item"}
              >
                {m.label}
              </Link>
            ))}
          </nav>
          <div className="row">
            <span className="badge badge-selesai">☁ Supabase Aktif</span>
            <button
              className="btn btn-dark btn-small"
              onClick={async () => {
                await supabase?.auth.signOut();
                router.replace("/login");
              }}
            >
              Kasir: {auth.profile.name} · Keluar
            </button>
          </div>
        </div>
      </header>
      <main className="container">{children}</main>
    </>
  );
}
