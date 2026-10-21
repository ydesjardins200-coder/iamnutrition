import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";

export const metadata: Metadata = { title: "Mot de passe oublié", robots: { index: false } };

/**
 * The reset email is not configured yet on the API side (no email sender).
 * Honest message + contact, rather than a fake confirmation.
 */
export default function ForgotPasswordPage() {
  return (
    <AuthShell>
      <div className="auth-in">
        <h1 className="font-display text-[2.4rem] font-bold leading-[1.05] tracking-[-0.03em] text-spruce sm:text-[2.9rem]">Mot de passe oublié?</h1>
        <p className="mt-4 text-[17px] text-spruce/75">
          La réinitialisation par courriel arrive très bientôt. D&apos;ici là, écris-nous à partir de la page Contact avec l&apos;adresse courriel de ton compte : on t&apos;aide à retrouver ton accès.
        </p>
        <div className="mt-8 flex flex-col gap-3">
          <Link href="/contact" className="flex min-h-[54px] items-center justify-center rounded-full bg-spruce font-bold text-white transition hover:bg-[#1b583b]">Nous écrire</Link>
          <Link href="/connexion" className="flex min-h-[54px] items-center justify-center rounded-full border border-[#dae5db] font-bold text-spruce transition hover:border-leaf">Retour à la connexion</Link>
        </div>
      </div>
    </AuthShell>
  );
}
