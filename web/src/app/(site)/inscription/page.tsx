import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Créer un compte" };

export default function RegisterPage() {
  return <div className="px-4"><Suspense><AuthForm mode="register" /></Suspense></div>;
}
