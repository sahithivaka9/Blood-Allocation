import type { Metadata } from "next";
import Link from "next/link";
import { PasswordForm } from "@/components/AccountForms";

export const metadata: Metadata = { title: "Account password", robots: { index: false } };

export default async function PasswordPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const isNew = (await searchParams).new === "1";
  return (
    <div className="narrow">
      <h1>{isNew ? "Create your account" : "Reset your password"}</h1>
      <p>We&apos;ll email you a code to check the address is yours. {isNew ? "Request updates go there too." : "Your other devices will be logged out."}</p>
      <PasswordForm key={String(isNew)} isNew={isNew} />
      <p><Link href="/login">Back to log in</Link></p>
    </div>
  );
}
