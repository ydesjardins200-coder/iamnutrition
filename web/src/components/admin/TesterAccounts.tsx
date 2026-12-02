"use client";

import { useState } from "react";
import { ErrorNote, ICONS, Ico } from "@/components/app/ui";
import { adminApi, type TesterCreated } from "@/lib/api";
import { DeleteButton } from "./DeleteButton";

const plusDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA"); };
const MAX = 25;

/**
 * Tester accounts, made in one go: by number (made-up addresses, for people who just need a login) or by email.
 * Each has its own data and Premium offered until a date. The temporary passwords are shown once, here:
 * the server only keeps their hash. Also: delete every tester account when the tests are over.
 */
export function TesterAccounts({ onChanged }: { onChanged: () => void }) {
  const [mode, setMode] = useState<"count" | "emails">("count");
  const [count, setCount] = useState("5");
  const [emails, setEmails] = useState("");
  const [until, setUntil] = useState(plusDays(30));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<TesterCreated[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [deleted, setDeleted] = useState<string | null>(null);

  const list = emails.split(/[\n,;]+/).map((e) => e.trim()).filter(Boolean);
  const n = Number(count);
  const valid = until > plusDays(0) && (mode === "count" ? Number.isInteger(n) && n >= 1 && n <= MAX : list.length >= 1 && list.length <= MAX);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true); setError(null); setDeleted(null);
    try {
      setMade(await adminApi.createTesters(mode === "count" ? { count: n, until } : { emails: list, until }));
      setCopied(false);
      onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : "La création n'a pas fonctionné."); }
    finally { setBusy(false); }
  }

  if (made) {
    const ok = made.filter((m) => m.status === "created");
    const text = [`I AM NUTRITION, comptes testeurs (Premium jusqu'au ${until})`, `Connexion : ${window.location.origin}/connexion`, "", ...ok.map((m) => `${m.email}   ${m.password}`)].join("\n");
    return (
      <div>
        <h3 className="font-display text-lg font-bold">{ok.length} compte{ok.length > 1 ? "s" : ""} créé{ok.length > 1 ? "s" : ""}</h3>
        {ok.length > 0 && (
          <p className="mt-2 flex gap-2 rounded-2xl bg-[#fcefd6] px-4 py-3 text-sm text-[#5c3a0a]">
            <Ico d="M12 8v.5M12 11v5M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z" size={18} className="mt-0.5 shrink-0" />
            <span>Note ces mots de passe maintenant : ils ne seront plus affichés. Chaque testeur peut changer le sien dans Compte.</span>
          </p>
        )}
        <ul className="mt-3 overflow-hidden rounded-2xl bg-white ring-1 ring-spruce/10" aria-label="Comptes créés">
          {made.map((m) => (
            <li key={m.email} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-spruce/[0.06] px-4 py-3 last:border-0">
              <span className="min-w-0 break-all text-[15px] font-semibold">{m.email}</span>
              {m.status === "created" ? <code className="rounded-lg bg-sprout-2 px-2 py-1 text-[15px] font-semibold tracking-wide">{m.password}</code>
                : <span className="text-sm text-[#8a5410]">{m.status === "exists" ? "Ce compte existe déjà : rien n'a changé" : "Courriel invalide"}</span>}
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          {ok.length > 0 && (
            <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setError("La copie n'a pas fonctionné : sélectionne la liste à la main."); } }}
              className="btn-primary min-h-11 !px-5"><Ico d={copied ? ICONS.check : ICONS.copy} size={17} />{copied ? "Liste copiée" : "Copier la liste"}</button>
          )}
          <button type="button" onClick={() => setMade(null)} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-5">En créer d&apos;autres</button>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </div>
    );
  }

  return (
    <form onSubmit={create} noValidate>
      <p className="text-sm text-spruce/70">Chaque testeur a son propre compte et ses propres données, avec Premium offert. Ces comptes portent l&apos;étiquette « Testeur » et ne comptent pas dans le tableau de bord.</p>
      <fieldset className="mt-4">
        <legend className="text-sm font-bold">Comment les créer ?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {([["count", "Par nombre", "Adresses inventées, ex. testeur-k7m2@iam.test"], ["emails", "Par courriel", "Le vrai courriel de chaque testeur"]] as const).map(([k, l, sub]) => (
            <label key={k} className={`flex cursor-pointer gap-3 rounded-2xl border px-4 py-3 ${mode === k ? "border-leaf bg-sprout-2" : "border-spruce/15 bg-white"}`}>
              <input type="radio" name="tester-mode" checked={mode === k} onChange={() => setMode(k)} className="mt-1 h-4 w-4 accent-[#2f7232]" />
              <span><span className="block font-bold">{l}</span><span className="block text-[13px] text-spruce/65">{sub}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      {mode === "count" ? (
        <label className="mt-4 block text-sm font-bold" htmlFor="tester-count">Nombre de comptes (1 à {MAX})
          <input id="tester-count" type="number" inputMode="numeric" min={1} max={MAX} value={count} onChange={(e) => setCount(e.target.value)}
            className="mt-1 block h-12 w-28 rounded-2xl border border-spruce/15 bg-white px-4 text-base font-normal outline-none focus:border-leaf" />
        </label>
      ) : (
        <label className="mt-4 block text-sm font-bold" htmlFor="tester-emails">Courriels, un par ligne (au plus {MAX})
          <textarea id="tester-emails" rows={4} value={emails} onChange={(e) => setEmails(e.target.value)} placeholder={"dom@exemple.com\npatrick@exemple.com"} autoComplete="off" spellCheck={false}
            className="mt-1 block w-full rounded-2xl border border-spruce/15 bg-white px-4 py-3 text-base font-normal outline-none focus:border-leaf" />
        </label>
      )}
      <label className="mt-4 block text-sm font-bold" htmlFor="tester-until">Premium offert jusqu&apos;au
        <input id="tester-until" type="date" value={until} min={plusDays(1)} onChange={(e) => setUntil(e.target.value)}
          className="mt-1 block h-12 rounded-2xl border border-spruce/15 bg-white px-4 text-base font-normal outline-none focus:border-leaf" />
      </label>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="submit" disabled={!valid || busy} className="btn-primary mt-5 min-h-12 w-full disabled:opacity-50 sm:w-auto sm:!px-6">{busy ? "Création…" : "Créer les comptes"}</button>

      {deleted ? <p role="status" className="mt-4 border-t border-spruce/[0.07] pt-4 text-sm font-semibold text-leaf-dark">{deleted}</p> : (
        <>
          <DeleteButton what="tous les comptes testeurs" onDelete={async () => {
            const r = await adminApi.deleteTesters();
            setDeleted(`${r.deleted} compte${r.deleted > 1 ? "s" : ""} testeur${r.deleted > 1 ? "s" : ""} supprimé${r.deleted > 1 ? "s" : ""}.${r.kept ? ` ${r.kept} gardé${r.kept > 1 ? "s" : ""} (rôle d'équipe ou abonnement actif).` : ""}`);
            onChanged();
          }} />
          <p className="mt-2 text-[13px] text-spruce/60">À la fin des tests : les comptes testeurs et leurs données sont effacés pour de bon. Ceux qui ont un rôle d&apos;équipe (admin, pro, contenu) ou un abonnement actif sont gardés.</p>
        </>
      )}
    </form>
  );
}
