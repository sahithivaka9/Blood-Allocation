import Link from "next/link";
import { logout } from "@/app/staff/actions";

export function StaffNav({ bank }: { bank: string }) {
  return (
    <>
      <p className="muted">{bank}</p>
      <nav className="staff-nav">
        <Link href="/staff">Requests</Link>
        <Link href="/staff/stock">Stock</Link>
        <Link href="/staff/history">History</Link>
        <form action={logout}><button className="link">Log out</button></form>
      </nav>
    </>
  );
}
