import type { Metadata } from "next";
import { LoginForm } from "@/components/StaffForms";

export const metadata: Metadata = { title: "Staff login", robots: { index: false } };

export default function LoginPage() {
  return <><h1>Blood bank staff login</h1><LoginForm /></>;
}
