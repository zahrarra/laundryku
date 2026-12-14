"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import type { AuthState } from "@/lib/useAuth";

const MENU = [
  { href: "/", label: "Beranda" },
  { href: "/order/baru", label: "Order Baru" },
  { href: "/order", label: "Daftar Order" },
  { href: "/laporan", label: "Laporan" },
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
          <div>
            <strong>{auth.laundry?.name ?? "LaundryKu"}</strong>
            <div className="muted small">Halo, {auth.profile.name}</div>
          </div>
          <button
            className="btn btn-ghost btn-small"
            onClick={async () => {
              await supabase?.auth.signOut();
              router.replace("/login");
            }}
          >
            Keluar
          </button>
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
      </header>
      <main className="container">{children}</main>
    </>
  );
}
