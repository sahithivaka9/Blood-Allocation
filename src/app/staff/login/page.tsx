import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/StaffForms";

export const metadata: Metadata = { title: "Staff login", robots: { index: false } };

export default function LoginPage() {
  return (
    <div className="narrow">
      <h1>Staff and authority login</h1>
      <p>For blood bank staff and the authority that reviews requests. Use the login you were given.</p>
      <section className="panel"><LoginForm /></section>
      <p className="muted">Looking for blood? <Link href="/">Search here</Link></p>
    </div>
  );
}
