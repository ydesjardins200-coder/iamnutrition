import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { BrandLogo } from "@/components/BrandLogo";
import "./join.css";
import { RegisterForm } from "@/components/auth/RegisterForm";

export const metadata: Metadata = { title: "Créer un compte", robots: { index: false } };

export default function RegisterPage() {
  return <main className="iam-join">
    <section>
      <Link href="/" aria-label="I AM NUTRITION, accueil"><BrandLogo height={42}/></Link>
      <Suspense><RegisterForm /></Suspense>
    </section>
    <aside>
      <Image src="/v8/summit.webp" alt="" fill priority unoptimized/>
      <div><span>I AM NUTRITION</span>
        <p>Mange. Bouge.<br/><em>Progresse.</em></p>
        <div className="join-note"><b>Ta première semaine</b>
          <ol><li>Découvre tes besoins</li><li>Note tes repas et tes activités</li><li>Consulte ton premier bilan</li></ol>
        </div>
      </div>
    </aside>
  </main>;
}
