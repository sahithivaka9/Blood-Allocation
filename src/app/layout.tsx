import type { Metadata, Viewport } from "next";
import "@fontsource-variable/figtree";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { currentUser } from "@/lib/auth";
import { config } from "@/lib/config";

export const metadata: Metadata = {
  title: "Blood Finder India (demo)", description: "Find blood near you. Demo using stock from e-RaktKosh.",
  appleWebApp: { capable: true, title: "Blood Finder" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f2f3a" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="en-IN">
      <body>
        <header>
          <SiteHeader loggedIn={user !== null} loginRequired={config.requireLogin} />
        </header>
        <main>{children}</main>
        <footer>
          <p>Demo website, not run by the government. Stock data: <a href="https://eraktkosh.mohfw.gov.in">e-RaktKosh</a>, Ministry of Health and Family Welfare. Always call the blood bank to confirm.</p>
        </footer>
      </body>
    </html>
  );
}
