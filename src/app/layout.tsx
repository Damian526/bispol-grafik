import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Grafik zmian — Bispol",
  description: "Przeglądarka i analiza grafiku zmian oraz godzin pracy",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl">
      <body>{children}</body>
    </html>
  );
}
