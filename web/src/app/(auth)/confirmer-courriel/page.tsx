import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { ConfirmEmail } from "@/components/auth/ConfirmEmail";

export const metadata: Metadata = { title: "Confirmer mon courriel", robots: { index: false }, referrer: "no-referrer" };

export default function ConfirmEmailPage() {
  return <AuthShell><Suspense><ConfirmEmail /></Suspense></AuthShell>;
}
