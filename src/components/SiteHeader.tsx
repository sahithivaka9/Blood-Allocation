"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function SiteHeader({ loggedIn, loginRequired }: { loggedIn: boolean; loginRequired: boolean }) {
  const path = usePathname();
  const staff = path.startsWith("/staff");
  return (
    <>
      <Link href={staff ? "/staff" : "/"} className="brand">
        <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><path d="M16 2C12 10 6 14 6 20a10 10 0 0 0 20 0C26 14 20 10 16 2z" fill="#ff6b6b" /></svg>
        Blood Finder{staff && <span className="staff-badge">Staff</span>}
      </Link>
      {!staff && (loggedIn || !loginRequired) && (
        <nav aria-label="Main">
          <Link href="/" className="wide-only" aria-current={path === "/" ? "page" : undefined}>Find blood</Link>
          <Link href="/r" aria-current={path === "/r" ? "page" : undefined}>My requests</Link>
          {loggedIn ? <Link href="/account" aria-current={path === "/account" ? "page" : undefined}>Account</Link> : <Link href="/staff">Staff</Link>}
        </nav>
      )}
    </>
  );
}
