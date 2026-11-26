"use client";

import { useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, PageHead, Spinner } from "@/components/app/ui";
import { adminApi, type StaffRole, type TeamMember } from "@/lib/api";

const ROLES: { key: StaffRole; label: string; sub: string }[] = [
  { key: "admin", label: "Admin", sub: "Tout : tableau de bord, équipe, membres, contenu" },
  { key: "content", label: "Contenu", sub: "Plans types, recettes, aliments (pas les membres ni la facturation)" },
  { key: "pro", label: "Pro", sub: "Portail pro : ses propres clients" },
];
const ROLE_CHIP: Record<StaffRole, string> = { admin: "bg-[#fcefd6] text-[#7a4c0c]", content: "bg-[#efe6f2] text-[#5a3b65]", pro: "bg-[#eef5fb] text-[#1d4f7a]" };

/** Who has access to what. Roles go to accounts that already exist, with a confirmed email. */
export default function TeamPage() {
  const [team, setTeam] = useState<TeamMember[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [roles, setRoles] = useState<StaffRole[]>(["content"]);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => adminApi.team().then(setTeam).catch(() => setError("Impossible de charger l'équipe."));
  useEffect(() => { load(); }, []);

  async function save(target: string, next: StaffRole[]) {
    setBusy(target); setError(null);
    try { await adminApi.setRoles(target, next); await load(); return true; }
    catch (e) { setError(e instanceof Error ? e.message : "Le changement n'a pas fonctionné."); return false; }
    finally { setBusy(null); }
  }

  return (
    <>
      <PageHead title="Équipe et accès" sub="Qui peut gérer l'app. Chaque changement est inscrit au journal des actions." />
      {error && <ErrorNote>{error}</ErrorNote>}

      <section className="mb-6 rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05] sm:p-6">
        <h2 className="font-display text-lg font-bold">Donner un accès</h2>
        <p className="mt-1 text-sm text-spruce/60">La personne doit d&apos;abord créer son compte dans l&apos;app et confirmer son courriel.</p>
        <form className="mt-4 grid gap-4" onSubmit={async (e) => { e.preventDefault(); if (email.trim() && roles.length && await save(email.trim(), roles)) setEmail(""); }}>
          <label className="block text-sm font-bold" htmlFor="team-email">Courriel du compte
            <input id="team-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="prenom@exemple.com"
              className="mt-1.5 block h-12 w-full max-w-md rounded-xl border border-spruce/15 bg-white px-3 text-base outline-none focus:border-leaf" />
          </label>
          <fieldset>
            <legend className="text-sm font-bold">Accès</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {ROLES.map((r) => (
                <label key={r.key} className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 ${roles.includes(r.key) ? "border-leaf/50 bg-sprout-2" : "border-spruce/12 bg-white"}`}>
                  <input type="checkbox" checked={roles.includes(r.key)} onChange={(e) => setRoles(e.target.checked ? [...roles, r.key] : roles.filter((x) => x !== r.key))} className="mt-0.5 h-5 w-5 accent-[#3e8e41]" />
                  <span><span className="block font-bold">{r.label}</span><span className="block text-[13px] text-spruce/60">{r.sub}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <button type="submit" disabled={busy !== null || !email.trim() || roles.length === 0} className="btn-primary min-h-12 w-fit !px-6 disabled:opacity-50">
            <Ico d={ICONS.plus} size={18} />{busy === email.trim() ? "…" : "Donner l'accès"}
          </button>
        </form>
      </section>

      <h2 className="mb-3 font-display text-lg font-bold">Accès actuels</h2>
      {!team ? <Spinner /> : (
        <ul className="overflow-hidden rounded-[24px] bg-white ring-1 ring-spruce/[0.05]">
          {team.map((m) => (
            <li key={m.email} className="flex flex-wrap items-center gap-3 border-b border-spruce/[0.06] px-4 py-3.5 last:border-0">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-spruce text-sm font-bold uppercase text-white">{m.email[0]}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{m.email}{m.isMe && <span className="ml-2 text-[12px] font-semibold text-spruce/50">(toi)</span>}</p>
                <p className="text-[13px] text-spruce/55">Compte créé le {new Date(m.createdAt).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" })}{!m.emailConfirmed && " · courriel non confirmé"}</p>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Accès de ${m.email}`}>
                {ROLES.map((r) => {
                  const on = m.roles.includes(r.key);
                  const locked = r.key === "admin" && on && m.isMe;
                  return (
                    <button key={r.key} type="button" aria-pressed={on} disabled={busy !== null || locked} title={locked ? "Tu ne peux pas retirer ton propre accès admin." : undefined}
                      onClick={() => save(m.email, on ? m.roles.filter((x) => x !== r.key) : [...m.roles, r.key])}
                      className={`app-press inline-flex h-9 items-center gap-1 rounded-full px-3 text-[13px] font-bold transition-colors disabled:cursor-not-allowed ${on ? ROLE_CHIP[r.key] : "border border-dashed border-spruce/20 text-spruce/45 hover:text-spruce"}`}>
                      {on && <Ico d={ICONS.check} size={13} />}{r.label}
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
