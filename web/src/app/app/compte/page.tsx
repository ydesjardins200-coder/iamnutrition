"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardTitle, ErrorNote, ICONS, Ico, PageHead } from "@/components/app/ui";
import { useMe } from "@/components/MeProvider";
import { PremiumPromptsSetting } from "@/components/app/PremiumPrompts";
import { readTheme, saveTheme, type ThemeChoice } from "@/lib/theme";
import { InstallCard } from "@/components/app/InstallCard";
import { NotificationsCard } from "@/components/app/Notifications";
import { api, can, ApiError, linkApi, photoApi, type MyPro, type PhotoStatus } from "@/lib/api";
import { cleanCode, referralApi, type MyReferral } from "@/lib/referrals";

const field = "mt-1.5 block h-12 w-full rounded-2xl border border-spruce/15 bg-white px-4 text-base outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15";

export default function AccountPage() {
  const { me } = useMe();
  const name = me.firstName || me.email.split("@")[0];
  return (
    <>
      <PageHead title="Compte" />
      <section className="app-rise mb-6 flex flex-wrap items-center gap-4 rounded-[28px] bg-spruce p-5 text-white sm:p-6">
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-[#a6dc8c] font-display text-2xl font-extrabold text-spruce">{name.charAt(0).toLocaleUpperCase("fr-CA")}</span>
        <div className="min-w-[11rem] flex-1">
          <div className="font-display text-2xl font-bold">{name}</div>
          <div className="break-words text-sm text-[#c9e3b8] [overflow-wrap:anywhere]">{me.email}</div>
        </div>
        <Link href="/app/abonnement" className={`app-press inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold ${me.premium ? "bg-citrus text-spruce" : "bg-white text-spruce"}`}>
          <Ico d={ICONS.plan} size={16} />{me.premium ? "Premium" : "Passer à Premium"}
        </Link>
      </section>

      <Group title="Sécurité">
        {!me.emailConfirmed && <ConfirmCard />}
        <PasswordCard />
      </Group>
      <Group title="Application">
        <ThemeCard />
        <NotificationsCard />
        <RemindersCard />
        {!me.premium && <PremiumPromptsSetting />}
        <InstallCard />
      </Group>
      <Group title="Confidentialité">
        <PromoCard />
        <ProsCard />
        {can(me, "meal-photo") && <PhotoConsentCard />}
        <ExportCard />
        <DeleteCard />
      </Group>
    </>
  );
}

/** The pro's promo code this account came through (set once). It shares none of the member's data. */
function PromoCard() {
  const [mine, setMine] = useState<MyReferral | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { referralApi.mine().then(setMine).catch(() => {}); }, []);
  if (!mine) return null;
  async function apply(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    try { setMine(await referralApi.apply(code)); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Impossible d'enregistrer ce code."); }
  }
  return (
    <Card>
      <CardTitle icon={ICONS.sparkle} title="Code promo" sub={mine.code ? undefined : "Ton professionnel t'a donné un code? Entre-le ici. Il ne lui donne aucun accès à tes données."} />
      {mine.code ? (
        <p className="mt-3 text-sm text-spruce/80">Ton compte est rattaché au code <strong>{mine.code}</strong>{mine.proName ? <> de {mine.proName}</> : null}. Ce code ne donne aucun accès à tes données.{mine.earns ? ` Ce professionnel peut recevoir une ristourne sur ${mine.earns.subscription && mine.earns.shop ? "ton abonnement et tes achats à la boutique" : mine.earns.subscription ? "ton abonnement" : "tes achats à la boutique"}.` : ""}</p>
      ) : (
        <form onSubmit={apply} className="mt-3 flex flex-wrap gap-2">
          <label htmlFor="mon-code-promo" className="sr-only">Code promo</label>
          <input id="mon-code-promo" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} autoComplete="off" autoCapitalize="characters" spellCheck={false} minLength={4} maxLength={20} required placeholder="CODE"
            className="h-11 min-w-0 flex-1 rounded-xl border border-spruce/15 bg-white px-4 font-semibold tracking-[0.06em] outline-none focus:border-leaf" />
          <button type="submit" className="btn-primary min-h-11 !px-5">Appliquer</button>
          {error && <p role="alert" className="w-full text-sm text-[#8a2a20]">{error}</p>}
        </form>
      )}
    </Card>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-7 has-[>div:empty]:hidden">
      <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.1em] text-spruce/55">{title}</h2>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">{children}</div>
    </section>
  );
}

function PasswordCard() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await api.changePassword(current, next);
      setCurrent(""); setNext("");
      setMsg({ ok: true, text: "Mot de passe modifié." });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "La modification n'a pas fonctionné." });
    } finally { setBusy(false); }
  }

  return (
    <Card>
      <CardTitle icon={ICONS.lock} title="Mot de passe" />
      <form onSubmit={submit} className="mt-3 space-y-3">
        <label className="block text-sm font-bold">Mot de passe actuel
          <input className={field} type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        </label>
        <label className="block text-sm font-bold">Nouveau mot de passe
          <input className={field} type="password" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} />
          <span className="mt-1 block text-xs font-normal text-spruce/55">8 caractères minimum, avec un chiffre et une lettre minuscule.</span>
        </label>
        {msg && (msg.ok ? <p role="status" className="rounded-xl bg-sprout px-3 py-2 text-sm font-semibold text-[#235c26]">{msg.text}</p> : <ErrorNote>{msg.text}</ErrorNote>)}
        <button className="btn-primary min-h-12 !px-6" disabled={busy}>{busy ? "Modification…" : "Modifier le mot de passe"}</button>
      </form>
    </Card>
  );
}

function ExportCard() {
  return (
    <Card>
      <CardTitle icon={ICONS.download} title="Tes données" sub="Télécharge une copie de ton profil, de ton journal, de tes pesées et de tes habitudes (format JSON)." />
      {/* Plain link: the browser downloads the file with the session cookie. */}
      <a href="/api/account/export" download className="btn-ghost mt-4 min-h-11 border-spruce/15 bg-white !px-5">Télécharger mes données</a>
    </Card>
  );
}

function DeleteCard() {
  const { me } = useMe();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await api.deleteAccount(password, me.id);
      router.replace("/?compte=supprime");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? err.message : err instanceof Error ? err.message : "La suppression n'a pas fonctionné.");
      setBusy(false);
    }
  }

  return (
    <Card className="ring-1 ring-[#f1d3cf]">
      <CardTitle icon={ICONS.trash} tone="danger" title="Supprimer mon compte" sub={<>Ton compte et toutes tes données (profil, journal, pesées, habitudes) sont effacés définitivement. Si tu as un abonnement actif, annule-le d&apos;abord. S&apos;il te reste des jours Premium déjà payés, ils prennent fin avec ton compte.</>} />
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="mt-4 min-h-11 rounded-full px-5 text-sm font-semibold text-[#a3321f] ring-1 ring-[#e7b4ac] hover:bg-[#fbeceb]">Supprimer mon compte…</button>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block text-sm font-bold">Confirme avec ton mot de passe
            <input className={field} type="password" autoComplete="current-password" required autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} className="min-h-11 rounded-full bg-[#a3321f] px-5 text-sm font-semibold text-white hover:bg-[#8a2a20] disabled:opacity-60">{busy ? "Suppression…" : "Supprimer définitivement"}</button>
            <button type="button" onClick={() => { setOpen(false); setPassword(""); setError(null); }} className="min-h-11 rounded-full px-5 text-sm font-semibold text-spruce/70 hover:bg-spruce/5">Annuler</button>
          </div>
        </form>
      )}
    </Card>
  );
}

/** Linked professionals (consent) with immediate withdrawal. */
/** Email not confirmed yet: resend the link. */
function ConfirmCard() {
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  return (
    <Card>
      <CardTitle icon={ICONS.mail} tone="citrus" title="Confirme ton courriel" sub={<>Clique le lien reçu à l&apos;inscription. Ça protège ton compte et c&apos;est requis pour un accès professionnel.</>} />
      <button type="button" disabled={state === "busy" || state === "sent"} onClick={async () => { setState("busy"); try { await api.resendConfirmation(); setState("sent"); } catch { setState("error"); } }}
        className="btn-ghost mt-3 min-h-11 border-spruce/15 bg-white !px-5">{state === "sent" ? "Courriel envoyé" : state === "busy" ? "…" : "Renvoyer le courriel"}</button>
      {state === "error" && <p className="mt-2 text-sm text-[#8a2a20]">Réessaie dans quelques minutes.</p>}
    </Card>
  );
}

/** Meal photo consent (Law 25): shown once the member has given it, so it can be withdrawn. */
function PhotoConsentCard() {
  const [s, setS] = useState<PhotoStatus | null>(null);
  useEffect(() => { photoApi.status().then(setS).catch(() => {}); }, []);
  if (!s?.enabled || !s.consented) return null;
  return (
    <Card>
      <CardTitle icon={ICONS.camera} title="Photos de repas" />
      <p className="mt-3 text-sm text-spruce/70">Tu as accepté que tes photos de repas soient analysées par notre fournisseur (Anthropic, aux États-Unis). Nous ne les gardons pas; il les efface dans les 30 jours.</p>
      <button type="button" onClick={async () => { await photoApi.consent(false).catch(() => {}); setS({ ...s, consented: false }); }}
        className="mt-3 min-h-10 rounded-full px-4 text-sm font-semibold text-[#a3321f] ring-1 ring-[#e7b4ac]">Retirer mon consentement</button>
    </Card>
  );
}

function ProsCard() {
  const [pros, setPros] = useState<MyPro[] | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [error, setError] = useState(false);
  async function share(p: MyPro, journal: boolean, sessions: boolean) {
    const show = (x: MyPro) => setPros((l) => (l ?? []).map((y) => (y.linkId === x.linkId ? x : y)));
    show({ ...p, sharesJournal: journal, sharesSessions: sessions }); setError(false);
    try { await linkApi.share(p.linkId, { journal, sessions }); } catch { show(p); setError(true); }
  }
  useEffect(() => { linkApi.pros().then(setPros).catch(() => setPros([])); }, []);
  if (!pros || pros.length === 0) return null;
  return (
    <Card>
      <CardTitle icon={ICONS.shield} title="Professionnels liés" />
      <p className="mt-3 text-sm text-spruce/70">Tu choisis ce que chacun voit. Un changement s&apos;applique tout de suite.</p>
      <ul className="mt-3 divide-y divide-spruce/[0.07]">
        {pros.map((p) => (
          <li key={p.linkId} className="flex flex-wrap items-center gap-3 py-3">
            <div className="flex-1"><div className="font-semibold">{p.proName}</div><div className="text-xs text-spruce/55">Depuis le {new Date(p.since).toLocaleDateString("fr-CA", { dateStyle: "long" })}</div></div>
            <div className="order-last w-full space-y-1">
              {p.training && <ShareSwitch label="Mes séances" on={p.sharesSessions} onChange={(v) => share(p, p.sharesJournal, v)} />}
              {p.nutrition && <ShareSwitch label="Mon journal, mes pesées et mes habitudes" on={p.sharesJournal} onChange={(v) => share(p, v, p.sharesSessions)} />}
            </div>
            <button type="button" onClick={async () => { if (armed !== p.linkId) { setArmed(p.linkId); return; } await linkApi.revoke(p.linkId).catch(() => {}); setPros((l) => (l ?? []).filter((x) => x.linkId !== p.linkId)); }}
              className={`min-h-10 rounded-full px-4 text-sm font-semibold ${armed === p.linkId ? "bg-[#a3321f] text-white" : "text-[#a3321f] ring-1 ring-[#e7b4ac]"}`}>{armed === p.linkId ? "Confirmer : délier" : "Délier mon compte"}</button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-[#8a2a20]">Le changement n&apos;a pas été enregistré. Réessaie.</p>}
    </Card>
  );
}

function ShareSwitch({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <span className="text-sm">{label}</span>
      <button type="button" role="switch" aria-checked={on} aria-label={`Partager : ${label}`} onClick={() => onChange(!on)}
        className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${on ? "bg-leaf-dark" : "bg-spruce/20"}`}>
        <span aria-hidden className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-[left] ${on ? "left-7" : "left-1"}`} />
      </button>
    </div>
  );
}

/** Light / dark / follow the phone (this device only). */
/** Reminder emails about a payment or an order left unfinished: on until the member says no. */
function RemindersCard() {
  const [on, setOn] = useState<boolean | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { api.emailReminders().then((r) => setOn(r.reminders)).catch(() => {}); }, []);
  if (on === null) return null;
  async function toggle() {
    const next = !on;
    setOn(next); setError(false);
    try { await api.setEmailReminders(next); } catch { setOn(!next); setError(true); }
  }
  return (
    <Card>
      <CardTitle icon={ICONS.note} title="Rappels par courriel" sub="Un paiement ou une commande laissés en route : un seul rappel, jamais plus d'un par semaine." />
      <div className="mt-4 flex items-center justify-between gap-4">
        <span className="text-sm text-spruce/75">Les courriels de ton compte (mot de passe, reçus) ne sont pas concernés.</span>
        <button type="button" role="switch" aria-checked={on} aria-label="Rappels par courriel" onClick={toggle}
          className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${on ? "bg-leaf-dark" : "bg-spruce/20"}`}>
          <span aria-hidden className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-[left] ${on ? "left-7" : "left-1"}`} />
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-[#8a2a20]">Le réglage n&apos;a pas été enregistré. Réessaie.</p>}
    </Card>
  );
}

function ThemeCard() {
  const [choice, setChoice] = useState<ThemeChoice>("auto");
  useEffect(() => setChoice(readTheme()), []);
  const opts: [ThemeChoice, string, string][] = [["auto", "Automatique", "Comme ton téléphone"], ["light", "Clair", "Toujours clair"], ["dark", "Sombre", "Toujours sombre"]];
  return (
    <Card>
      <CardTitle icon={THEME_ICON} title="Apparence" sub="Sur cet appareil seulement." />
      <div role="radiogroup" aria-label="Apparence" className="mt-4 grid grid-cols-3 gap-2">
        {opts.map(([k, label, sub]) => (
          <button key={k} type="button" role="radio" aria-checked={choice === k} onClick={() => { setChoice(k); saveTheme(k); }}
            className={`app-press flex min-h-[92px] flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center transition-colors ${choice === k ? "border-leaf bg-sprout-2 ring-2 ring-leaf/25" : "border-spruce/12 bg-white"}`}>
            <span aria-hidden className={`grid h-9 w-14 place-items-center overflow-hidden rounded-lg ring-1 ring-spruce/10 ${k === "dark" ? "bg-[#0b130f]" : k === "light" ? "bg-[#f4f7f1]" : "bg-[linear-gradient(90deg,#f4f7f1_50%,#0b130f_50%)]"}`}>
              <span className={`h-1.5 w-8 rounded-full ${k === "dark" ? "bg-[#3a8a3e]" : "bg-[#3e8e41]"}`} />
            </span>
            <span className="text-sm font-bold leading-tight">{label}</span>
            <span className="text-[11.5px] leading-tight text-spruce/55">{sub}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}

const THEME_ICON = "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z";

