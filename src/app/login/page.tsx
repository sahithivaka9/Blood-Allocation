import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { UserLoginForm } from "@/components/AccountForms";
import { currentUser } from "@/lib/auth";
import { config } from "@/lib/config";

export const metadata: Metadata = { title: "Log in: Blood Finder India (demo)" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  if (!config.requireLogin || (await currentUser())) redirect("/");
  const { next } = await searchParams;
  return (
    <div className="narrow">
      <section className="hero">
        <h1>Find blood near you</h1>
        <p>Log in to search blood banks across India and reserve units.</p>
        <a className="button hero-call" href="tel:112">Emergency? Call 112</a>
      </section>
      <section className="panel" aria-labelledby="login-title">
        <h2 id="login-title">Log in</h2>
        <UserLoginForm next={typeof next === "string" ? next : ""} />
        <p className="card-top"><Link href="/password?new=1">Create an account</Link><Link href="/password">Forgot password?</Link></p>
      </section>
      <Link className="panel staff-entry" href="/staff/login"><strong>Blood bank staff</strong><span>Go to staff login →</span></Link>
      <p className="notice"><strong>Demo website:</strong> stock figures come from e-RaktKosh and can be out of date. In an emergency, contact your hospital first.</p>
    </div>
  );
}
