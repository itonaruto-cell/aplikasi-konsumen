import { NAMA_APP } from '../lib/cabang';
import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Sans } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Huruf halaman Performa
const instrument = Instrument_Sans({
  variable: "--font-instrument",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: NAMA_APP,
  description: `Performa tim & data konsumen ${NAMA_APP}`,
  manifest: "/manifest.json",
};

// Pasang mode terang/gelap sebelum halaman tampil supaya tidak berkedip.
// Pilihan disimpan di HP (ck_theme = "light" / "dark"); kalau belum pernah memilih, ikut pengaturan HP.
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('ck_theme');var d=t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${instrument.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
