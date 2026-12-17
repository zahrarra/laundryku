import type { Metadata, Viewport } from "next";
import SplashScreen from "@/components/SplashScreen";
import { DEFAULT_LAUNDRY_CONFIG } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: `${DEFAULT_LAUNDRY_CONFIG.name} — Kasir Laundry`,
  description:
    "Aplikasi kasir laundry: input order, nota digital WhatsApp, status cucian, laporan harian.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0F3D82",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(location.pathname.indexOf('/nota/')===0||sessionStorage.getItem('kk_splash_done')==='1'){document.documentElement.setAttribute('data-kk-splash','skip');}}catch(e){}",
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&family=Outfit:wght@600;700&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased">
        <SplashScreen />
        {children}
      </body>
    </html>
  );
}
