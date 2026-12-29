import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/AccountForms";
import { currentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  if (await currentUser()) redirect("/account");
  const { next } = await searchParams;
  return (
    <>
      <h1>Sign in</h1>
      <p>Get email updates about your requests and see them in one place. No password needed.</p>
      <SignInForm next={typeof next === "string" ? next : ""} />
      <p className="muted">In an emergency you don&apos;t need an account. Blood bank staff sign in <a href="/staff">here</a>.</p>
    </>
  );
}
