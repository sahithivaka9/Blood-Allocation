import type { Metadata, Viewport } from "next";
import "@fontsource-variable/figtree";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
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
          <SiteHeader loggedIn={user !== null} />
        </header>
        <main>{children}</main>
        <footer>
          <p>Demo website with sample stock. Always call the blood bank to confirm.</p>
        </footer>
      </body>
    </html>
  );
}
