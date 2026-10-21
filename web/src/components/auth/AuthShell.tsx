import Link from "next/link";
import { BrandLogo } from "../BrandLogo";
import { LogScreen } from "../phone/PocketScreens";

/**
 * Auth page frame (no marketing header/footer): centered two-column panel.
 * Left: logo + form. Right (≥ 900 px): sage background + app preview (interactive, sample data).
 */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-svh place-items-center bg-paper p-0 sm:p-6 lg:p-10">
      <div className="grid w-full max-w-[1300px] overflow-hidden bg-white sm:rounded-[28px] sm:border sm:border-[#e1e9de] sm:shadow-[0_24px_85px_rgba(23,61,41,.12)] min-[900px]:min-h-[min(810px,calc(100svh-80px))] min-[900px]:grid-cols-[46%_54%]">
        <section className="flex min-h-svh flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.75rem,env(safe-area-inset-top))] sm:min-h-0 sm:px-12 sm:py-12 lg:px-16">
          <Link href="/" aria-label="I AM NUTRITION, accueil" className="self-start"><BrandLogo height={44} /></Link>
          <div className="mx-auto my-auto w-full max-w-[420px] py-10">{children}</div>
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-spruce/65">
            {[["Données protégées (Loi 25)", "M12 3 5 6v5c0 4.6 3 8.4 7 10 4-1.6 7-5.4 7-10V6l-7-3Z"], ["Valeurs de Santé Canada", "M5 19c0-8 5.5-13 14-14-.5 8.5-5.5 13.5-14 14ZM5 19c3-4 6-7 10-9"], ["Téléphone et ordinateur", "M7 2.5h10v19H7zM11 18.5h2"]].map(([t, d]) => (
              <li key={t} className="flex items-center gap-1.5">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-leaf" aria-hidden><path d={d} /></svg>{t}
              </li>
            ))}
          </ul>
        </section>
        <aside aria-label="Aperçu de l'application I AM NUTRITION" className="relative hidden place-items-center overflow-hidden bg-[#eef6ec] bg-[url('/images/auth/fond.webp')] bg-cover bg-center p-10 min-[900px]:grid">
          <div className="auth-phone rotate-[6deg] drop-shadow-[28px_32px_40px_rgba(21,54,34,.25)]" style={{ zoom: 0.92 }}>
            <LogScreen />
          </div>
          <p className="absolute bottom-4 right-5 text-[11px] text-spruce/60">Aperçu de l&apos;app · données d&apos;exemple</p>
        </aside>
      </div>
    </main>
  );
}
