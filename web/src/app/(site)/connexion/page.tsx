import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Connexion" };

export default function LoginPage() {
  return <div className="px-4"><Suspense><AuthForm mode="login" /></Suspense></div>;
}
