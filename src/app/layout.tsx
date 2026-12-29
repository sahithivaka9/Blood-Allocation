import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "@fontsource-variable/figtree";
import "./globals.css";
import { currentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Blood Finder India (demo)", description: "Find and reserve blood near you. Demo with sample stock.",
  appleWebApp: { capable: true, title: "Blood Finder" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f2f3a" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="en-IN">
      <body>
        <header>
          <Link href="/" className="brand">
            <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><path d="M16 2C12 10 6 14 6 20a10 10 0 0 0 20 0C26 14 20 10 16 2z" fill="#ff6b6b" /></svg>
            Blood Finder
          </Link>
          <nav aria-label="Main">
            <Link href="/r">Find code</Link>
            <Link href={user ? "/account" : "/account/sign-in"}>{user ? "My requests" : "Sign in"}</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer>
          <p>Demo website with sample stock. Always call the blood bank to confirm.</p>
          <Link href="/staff">Blood bank staff</Link>
        </footer>
      </body>
    </html>
  );
}
