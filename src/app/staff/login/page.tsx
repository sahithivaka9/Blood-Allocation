import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/StaffForms";

export const metadata: Metadata = { title: "Staff login", robots: { index: false } };

export default function LoginPage() {
  return (
    <div className="narrow">
      <h1>Blood bank staff login</h1>
      <p>For blood bank staff only. Use the login given to your blood bank.</p>
      <section className="panel"><LoginForm /></section>
      <p className="muted">Looking for blood? <Link href="/login">Go to the public login</Link></p>
    </div>
  );
}
