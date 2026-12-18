import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import { AppStateProvider } from "@/hooks/useAppState";
import "./globals.css";

// Arc UI: Geist untuk judul besar (--font-display), Inter untuk teks & kontrol (--font-body)
const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Smart Wallet - Personal Finance",
  description: "Aplikasi keuangan pribadi modern yang melacak pengeluaran, anggaran, portofolio, dan langganan.",
};

// Warna bilah browser HP mengikuti latar terang Arc; viewportFit supaya safe-area (notch) terbaca
export const viewport: Viewport = {
  themeColor: "#ffffff",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      data-accent="green"
      className={`${geist.variable} ${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background">
        <AppStateProvider>{children}</AppStateProvider>
      </body>
    </html>
  );
}
