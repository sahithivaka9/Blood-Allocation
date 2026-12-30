"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/staff/actions";

/** bank is null for the authority, which has no stock of its own. */
export function StaffNav({ bank }: { bank: { name: string; city: string } | null }) {
  const path = usePathname();
  const link = (href: string, label: string) => <Link href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>;
  return (
    <>
      <p className="muted">{bank ? `${bank.name}, ${bank.city}` : "Authority: requests for every blood bank"}</p>
      <nav className="staff-nav" aria-label="Staff">
        {link("/staff", "Requests")}
        {bank && link("/staff/stock", "Stock")}
        {link("/staff/history", "History")}
        <form action={logout}><button className="link">Log out</button></form>
      </nav>
    </>
  );
}
