import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LockIn — Private University & Relocation Hub",
  description: "Private 2-user university discovery, application tracker, and relocation hub.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
