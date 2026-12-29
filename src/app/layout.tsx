import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = { title: "Blood Finder India (demo)", description: "Find and reserve blood near you. Demo with sample stock.", appleWebApp: { capable: true, title: "Blood Finder" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#b91c1c" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <header><Link href="/">Blood Finder <small>demo</small></Link><nav><Link href="/r">My reservation</Link><Link href="/staff">Staff</Link></nav></header>
        <main>{children}</main>
      </body>
    </html>
  );
}
