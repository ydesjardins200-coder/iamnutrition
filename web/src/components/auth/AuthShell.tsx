import Image from "next/image";
import Link from "next/link";
import photo from "@/assets/home/accueil-hero.webp";
import { BrandLogo } from "../BrandLogo";

const POINTS = ["Tes besoins calculés", "Ta séance du jour", "Ton bilan de la semaine"];
const TRUST: [string, string][] = [
  ["Données protégées (Loi 25)", "M12 3 5 6v5c0 4.6 3 8.4 7 10 4-1.6 7-5.4 7-10V6l-7-3Z"],
  ["Valeurs de Santé Canada", "M5 19c0-8 5.5-13 14-14-.5 8.5-5.5 13.5-14 14ZM5 19c3-4 6-7 10-9"],
  ["Téléphone et ordinateur", "M7 2.5h10v19H7zM11 18.5h2"],
];

/**
 * Auth page frame (no marketing header/footer): centered two-column panel.
 * Left: logo + form. Right (≥ 900 px): the photo of the home page with the promise of the plan on a light card.
 */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-svh place-items-center bg-paper p-0 sm:p-6 lg:p-10">
      <div className="grid w-full max-w-[1300px] overflow-hidden bg-surface sm:rounded-[28px] sm:border sm:border-line sm:shadow-[0_30px_70px_-50px_rgba(18,55,42,.55)] min-[900px]:min-h-[min(810px,calc(100svh-80px))] min-[900px]:grid-cols-[46%_54%]">
        <section className="flex min-h-svh flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.75rem,env(safe-area-inset-top))] sm:min-h-0 sm:px-12 sm:py-12 lg:px-16">
          <Link href="/" aria-label="I AM NUTRITION, accueil" className="self-start"><BrandLogo height={44} /></Link>
          <div className="mx-auto my-auto w-full max-w-[420px] py-10">{children}</div>
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-[#44604f]">
            {TRUST.map(([t, d]) => (
              <li key={t} className="flex items-center gap-1.5">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-leaf-dark" aria-hidden><path d={d} /></svg>{t}
              </li>
            ))}
          </ul>
        </section>
        <aside aria-label="I AM NUTRITION en bref" className="relative hidden p-3 min-[900px]:block">
          <div className="relative h-full overflow-hidden rounded-[22px] bg-sprout-2">
            <div className="hero-breathe absolute inset-0">
              <Image src={photo} alt="Un homme en vêtements d'entraînement mange un bol de poulet, de riz et de brocoli au comptoir" fill priority placeholder="blur" sizes="(min-width: 900px) 54vw, 1px" quality={80} className="object-cover object-[86%_30%]" />
            </div>
            <div className="auth-in absolute inset-x-4 bottom-4 rounded-[20px] border border-white/70 bg-white/90 px-5 py-4 shadow-[0_24px_50px_-28px_rgba(18,55,42,.6)] backdrop-blur-md lg:inset-x-5 lg:bottom-5" style={{ animationDelay: "250ms" }}>
              <p className="font-display text-[1.35rem] font-bold leading-tight lg:text-[1.5rem]">Mange. Bouge. Complète. <span className="text-leaf-dark">Un seul plan.</span></p>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[0.86rem] text-[#33503f]">
                {POINTS.map((t) => (
                  <li key={t} className="flex items-center gap-1.5">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-leaf-dark"><path d="M5 12l5 5L20 7" /></svg>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
