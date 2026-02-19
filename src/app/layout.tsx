import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BRREG Screener",
  description: "NACE 70.100 · 70.200 · 64.200 – regnskapsfører mapping",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="no">
      <body>{children}</body>
    </html>
  );
}
