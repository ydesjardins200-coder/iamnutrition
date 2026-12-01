"use client";

import { useCallback, useEffect, useState } from "react";
import { BottomAction, Card, EmptyState, ErrorNote, ICONS, Ico, MEAL_LABEL, PageHead, Sheet, Spinner, Toast, mealNow, nf0, nf1 } from "@/components/app/ui";
import { QuantityStep } from "@/components/app/FoodPicker";
import { Welcome } from "@/components/app/Welcome";
import { BarcodeScanner } from "@/components/app/BarcodeScanner";
import { useMe } from "@/components/MeProvider";
import Link from "next/link";
import { api, can, defaultQuantity, fridgeApi, myFoodsApi, type Food, type Fridge, type FridgeInput, type FridgeItem, type FridgeLocation, type JournalEntry, type MealType, type RecipeIdea } from "@/lib/api";
import { unitLabel } from "@/lib/format";
import { addDays, todayISO } from "@/lib/day";

const PLACES: [FridgeLocation | "toBuy", string][] = [["Fridge", "Frigo"], ["Freezer", "Congélateur"], ["Pantry", "Garde-manger"], ["toBuy", "À racheter"]];
const UNITS = ["", "g", "kg", "ml", "l", "unité(s)", "paquet(s)"];
const EXPIRY: [string, number | null][] = [["Aucune", null], ["3 jours", 3], ["1 semaine", 7], ["2 semaines", 14], ["1 mois", 30]];

/** Status line of an item: expiry first, then "not used for". */
function statusOf(i: FridgeItem): { text: string; tone: "bad" | "warn" | "muted" } | null {
  if (i.daysLeft !== null && i.daysLeft < 0) return { text: i.daysLeft === -1 ? "Expiré hier" : `Expiré depuis ${-i.daysLeft} jours`, tone: "bad" };
  if (i.daysLeft === 0) return { text: "Expire aujourd'hui", tone: "bad" };
  if (i.daysLeft === 1) return { text: "Expire demain", tone: "warn" };
  if (i.daysLeft === 2) return { text: "Expire dans 2 jours", tone: "warn" };
  if (i.status === "unused") return { text: `Pas utilisé depuis ${i.daysUnused} jours`, tone: "warn" };
  if (i.daysLeft !== null) return { text: `Expire dans ${i.daysLeft} jours`, tone: "muted" };
  return null;
}

const PLACE_ICON: Record<FridgeLocation | "toBuy", string> = {
  Fridge: ICONS.fridge,
  Freezer: "M12 2v20M4.9 6l14.2 12M4.9 18 19.1 6M9 4l3 2 3-2M9 20l3-2 3 2",
  Pantry: "M8 3h8M7 6h10v13a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V6ZM7 10h10",
  toBuy: ICONS.cart,
};
/** Leading tile: the place's icon, colored by how urgent the item is. */
function ItemTile({ place, tone }: { place: FridgeLocation | "toBuy"; tone: "bad" | "warn" | "unused" | "ok" }) {
  const c = { bad: "bg-[#fbeceb] text-[#a3321f]", warn: "bg-[#fcefd6] text-[#8a5410]", unused: "bg-[#efe6f1] text-[#6d4a77]", ok: "bg-sprout-2 text-leaf-dark" }[tone];
  return <span aria-hidden className={`grid h-10 w-10 shrink-0 place-items-center rounded-[14px] ${c}`}><Ico d={PLACE_ICON[place]} size={19} /></span>;
}

const TONE = { bad: "bg-[#fbeceb] text-[#8a2a20]", warn: "bg-[#fcefd6] text-[#6b410c]", muted: "text-spruce/55" };

/** "Mon frigo": what is at home, what to use soon, what has been sleeping, and what to buy again. */
export default function FridgePage() {
  const { me } = useMe();
  const [f, setF] = useState<Fridge | null>(null);
  const [place, setPlace] = useState<FridgeLocation | "toBuy">("Fridge");
  const [editing, setEditing] = useState<FridgeItem | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [ideasOn, setIdeasOn] = useState(false);
  const [ideasOpen, setIdeasOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [using, setUsing] = useState<FridgeItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 6000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (me.hasProfile && can(me, "recipe-ideas")) fridgeApi.ideasStatus().then((s) => setIdeasOn(s.enabled)).catch(() => {}); }, [me]);
  const load = useCallback(() => fridgeApi.get(todayISO()).then(setF).catch(() => setError("Impossible de charger ton frigo.")), []);
  useEffect(() => { if (me.hasProfile) load(); }, [me.hasProfile, load]);
  if (!me.hasProfile) return <Welcome />;

  async function act(fn: () => Promise<unknown>) {
    setError(null);
    try { await fn(); await load(); } catch (e) { setError(e instanceof Error ? e.message : "L'action n'a pas fonctionné."); }
  }
  const shown = !f ? [] : place === "toBuy" ? f.toBuy : f.items.filter((i) => i.location === place);
  const count = (p: FridgeLocation | "toBuy") => (!f ? 0 : p === "toBuy" ? f.toBuy.length : f.items.filter((i) => i.location === p).length);
  const urgent = f?.items.filter((i) => i.status === "expired" || i.status === "soon") ?? [];

  async function copyList() {
    if (!f) return;
    try { await navigator.clipboard.writeText(f.toBuy.map((i) => `- ${i.name}`).join("\n")); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* clipboard unavailable */ }
  }

  return (
    <>
      <PageHead title="Mon frigo" sub="Ce que tu as à la maison, ce qu'il faut utiliser bientôt et ce qu'il faut racheter."
        action={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setEditing("new")} className="btn-primary min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />Ajouter</button>
            <button type="button" onClick={() => setScanning(true)} className="btn-ghost min-h-11 !px-5"><Ico d={ICONS.barcode} size={18} />Scanner l&apos;épicerie</button>
          </div>
        } />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}

      {urgent.length > 0 && (
        <Card className="app-rise mb-4 !bg-[#fcefd6]">
          <p className="font-bold text-[#6b410c]">À utiliser bientôt</p>
          <p className="mt-0.5 text-sm text-[#5c3a0a]">{urgent.map((i) => i.name).join(", ")}</p>
        </Card>
      )}

      {ideasOn && f && f.items.length >= 2 && (
        <button type="button" onClick={() => setIdeasOpen(true)}
          className="app-rise app-press mb-4 flex w-full items-center gap-4 rounded-[24px] bg-spruce p-5 text-left text-white">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/10"><Ico d={ICONS.bulb} size={22} /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-lg font-bold">Que cuisiner ?</span>
            <span className="block text-sm text-[#c9e3b8]">3 idées de recettes avec ce que tu as, en commençant par ce qui expire.</span>
          </span>
          <Ico d={ICONS.chevR} size={18} className="shrink-0" />
        </button>
      )}

      <div role="tablist" aria-label="Emplacement" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {PLACES.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={place === k} onClick={() => setPlace(k)}
            className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${place === k ? "bg-spruce text-white" : "bg-white text-spruce/70 ring-1 ring-spruce/10"}`}>
            {l}{f ? <span className="ml-1.5 opacity-70">{count(k)}</span> : null}
          </button>
        ))}
      </div>

      {!f ? <Spinner /> : shown.length === 0 ? (
        place === "toBuy"
          ? <EmptyState icon={ICONS.cart} title="Rien à racheter">Quand un aliment est fini, touche « Épuisé » : il s&apos;ajoute ici, prêt pour ta prochaine épicerie.</EmptyState>
          : <EmptyState icon={ICONS.fridge} title="Rien ici pour l'instant">Ajoute ce que tu as à la maison, avec sa date d&apos;expiration : on te rappellera de l&apos;utiliser avant qu&apos;il se perde.</EmptyState>
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-spruce/[0.07]">
            {shown.map((i) => {
              const st = place === "toBuy" ? null : statusOf(i);
              return (
                <li key={i.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <ItemTile place={place === "toBuy" ? "toBuy" : i.location} tone={place === "toBuy" ? "ok" : i.status === "expired" || i.daysLeft === 0 ? "bad" : i.status === "soon" ? "warn" : i.status === "unused" ? "unused" : "ok"} />
                  <button type="button" onClick={() => setEditing(i)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate font-semibold">{i.name}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-spruce/60">
                      {i.quantity !== null && <span>{nf1.format(i.quantity)} {i.unit ?? ""}</span>}
                      {st && <span className={`rounded-full ${st.tone === "muted" ? "" : "px-2 py-0.5 font-semibold"} ${TONE[st.tone]}`}>{st.text}</span>}
                    </span>
                  </button>
                  {place === "toBuy" ? (
                    <button type="button" onClick={() => act(() => fridgeApi.restock(todayISO(), i.id))}
                      className="app-press min-h-10 shrink-0 rounded-full bg-sprout px-4 text-sm font-bold text-leaf-dark">Racheté</button>
                  ) : (
                    <>
                      <button type="button" onClick={() => { setToast(null); setUsing(i); }} aria-label={`${i.name} : utilisé aujourd'hui`}
                        className="app-press min-h-10 shrink-0 rounded-full bg-sprout px-3 text-sm font-bold text-leaf-dark">Utilisé</button>
                      <button type="button" onClick={() => act(() => fridgeApi.out(todayISO(), i.id))} aria-label={`${i.name} : épuisé, à racheter`}
                        className="app-press min-h-10 shrink-0 rounded-full bg-spruce/[0.06] px-3 text-sm font-bold text-spruce/75">Épuisé</button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {place === "toBuy" && f && f.toBuy.length > 0 && (
        <button type="button" onClick={copyList} className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-leaf hover:underline">
          {copied ? "Liste copiée" : "Copier la liste"}
        </button>
      )}

      <BottomAction><button type="button" onClick={() => setEditing("new")} className="app-press btn-primary min-h-12"><Ico d={ICONS.plus} size={18} />Ajouter un aliment</button></BottomAction>

      <Sheet open={scanning} onClose={() => { setScanning(false); load(); }} title="Scanner l'épicerie">
        {scanning && <GroceryScan onDone={() => { setScanning(false); load(); }} />}
      </Sheet>

      <Sheet open={using !== null} onClose={() => setUsing(null)} title={using ? `${using.name} : utilisé` : ""}>
        {using && (
          <UseItem key={using.id} item={using}
            onEaten={async (e, meal) => {
              setUsing(null);
              const u = e.fridge && e.fridge.after !== null ? e.fridge : null;
              setToast(`${meal === "Snack" ? "Ajouté aux collations" : `Ajouté au ${MEAL_LABEL[meal].toLowerCase()}`}.${u ? (u.after === 0 ? " Il n'en reste plus." : ` Il te reste ${nf1.format(u.after!)} ${u.unit ?? ""}.`) : ""}`);
              await load();
            }}
            onJustUsed={async () => { const id = using.id; setUsing(null); await act(() => fridgeApi.used(todayISO(), id)); }} />
        )}
      </Sheet>

      <Sheet open={ideasOpen} onClose={() => setIdeasOpen(false)} title="Que cuisiner ?">
        {ideasOpen && <Ideas onToBuy={load} />}
      </Sheet>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Ajouter à mon frigo" : "Modifier"}>
        {editing !== null && (
          <ItemForm key={editing === "new" ? "new" : editing.id} item={editing === "new" ? null : editing} place={place === "toBuy" ? "Fridge" : place}
            onSave={async (x) => {
              await (editing === "new" ? fridgeApi.add(todayISO(), x) : fridgeApi.update(todayISO(), editing.id, x));
              setEditing(null); await load();
            }}
            onDelete={editing === "new" ? undefined : async () => { await fridgeApi.remove(editing.id); setEditing(null); await load(); }} />
        )}
      </Sheet>

      {toast && <Toast>{toast} <Link href="/app/journal" className="shrink-0 underline">Voir</Link></Toast>}
    </>
  );
}

const SCAN_STATUS = { added: "Ajouté", restocked: "Remis en stock", more: "Quantité ajoutée" };

/**
 * "Rentrer l'épicerie": scan the products one after the other while unpacking. Each one goes into the fridge with
 * its package size; the place is guessed (frozen → freezer, dry goods → pantry) and can be changed right here.
 */
function GroceryScan({ onDone }: { onDone: () => void }) {
  const [done, setDone] = useState<{ item: FridgeItem; status: keyof typeof SCAN_STATUS }[]>([]);
  const onCode = useCallback(async (code: string) => {
    const r = await fridgeApi.scan(todayISO(), code);
    navigator.vibrate?.([30, 60, 30]);
    setDone((d) => [r, ...d.filter((x) => x.item.id !== r.item.id)]);
  }, []);
  async function move(item: FridgeItem, location: FridgeLocation) {
    const updated = await fridgeApi.update(todayISO(), item.id, { name: item.name, foodId: item.foodId, quantity: item.quantity, unit: item.unit, location, expiresOn: item.expiresOn });
    setDone((d) => d.map((x) => (x.item.id === item.id ? { ...x, item: updated } : x)));
  }
  return (
    <div>
      <BarcodeScanner continuous onCode={onCode} onCancel={onDone} cancelLabel="Terminer" />
      {done.length > 0 && (
        <div className="mt-5">
          <p className="text-sm font-bold">{done.length} produit{done.length > 1 ? "s" : ""} rentré{done.length > 1 ? "s" : ""}</p>
          <ul className="mt-2 divide-y divide-spruce/[0.07] rounded-2xl bg-white ring-1 ring-spruce/[0.07]">
            {done.map(({ item, status }) => (
              <li key={item.id} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 font-semibold">{item.name}</span>
                  <span className="shrink-0 text-sm tabular-nums text-spruce/60">{item.quantity !== null ? `${nf1.format(item.quantity)} ${item.unit ?? ""}` : ""}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs font-semibold text-leaf">{SCAN_STATUS[status]}</span>
                  {PLACES.filter(([p]) => p !== "toBuy").map(([p, label]) => (
                    <button key={p} type="button" aria-pressed={item.location === p} onClick={() => move(item, p as FridgeLocation)}
                      className={`min-h-8 rounded-full px-3 text-xs font-semibold ${item.location === p ? "bg-spruce text-white" : "bg-spruce/[0.05] text-spruce/70"}`}>{label}</button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <button type="button" onClick={onDone} className="btn-primary mt-4 min-h-12 w-full justify-center">Terminer</button>
        </div>
      )}
    </div>
  );
}

/** Recipe ideas from the fridge (AI); nutrition per serving comes from our foods. Save to "Mes recettes", missing items to "À racheter". */
function Ideas({ onToBuy }: { onToBuy: () => void }) {
  const [ideas, setIdeas] = useState<RecipeIdea[] | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Record<number, number>>({});
  const [added, setAdded] = useState<string[]>([]);
  const ask = useCallback(() => {
    setIdeas(null); setError(null);
    fridgeApi.ideas(todayISO()).then((r) => { setIdeas(r.ideas); setLeft(r.remainingToday); })
      .catch((e) => { setError(e instanceof Error ? e.message : "Les idées ne répondent pas pour le moment."); setIdeas([]); });
  }, []);
  useEffect(() => { ask(); }, [ask]);

  async function save(i: number, idea: RecipeIdea) {
    const ingredients = idea.ingredients.filter((x) => x.foodId && x.quantity).map((x) => ({ foodId: x.foodId!, quantity: x.quantity! }));
    try { const r = await myFoodsApi.createRecipe({ name: idea.name, servings: idea.servings, ingredients }); setSaved({ ...saved, [i]: r.food.id }); }
    catch (e) { setError(e instanceof Error ? e.message : "L'enregistrement n'a pas fonctionné."); }
  }
  async function toBuy(name: string, foodId: number | null) {
    try { await fridgeApi.add(todayISO(), { name, foodId, location: "Fridge", out: true }); setAdded([...added, name]); onToBuy(); } catch { /* ignore */ }
  }

  if (!ideas) return (
    <div className="py-10 text-center">
      <Spinner />
      <p className="mt-3 text-sm text-spruce/65">On regarde ton frigo et on cherche des idées…</p>
    </div>
  );
  return (
    <div className="space-y-4">
      {error && <ErrorNote>{error}</ErrorNote>}
      {ideas.map((idea, i) => {
        const missing = idea.ingredients.filter((x) => !x.fromFridge && !x.basic);
        return (
          <Card key={i} className="!p-4 sm:!p-5">
            <h3 className="font-display text-lg font-bold leading-snug">{idea.name}</h3>
            <p className="mt-0.5 text-sm text-spruce/65">
              {idea.minutes} min · {idea.servings} portion{idea.servings > 1 ? "s" : ""} · {idea.perServing.complete ? "" : "environ "}{idea.perServing.kcal} kcal et {idea.perServing.proteinG} g de protéines par portion
            </p>
            <ul className="mt-3 space-y-1.5">
              {idea.ingredients.map((x) => (
                <li key={x.name} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0">
                    {x.name}
                    {x.fromFridge && <span className="ml-1.5 rounded-full bg-sprout px-1.5 py-0.5 text-[11px] font-bold text-[#235c26]">Dans ton frigo</span>}
                  </span>
                  <span className="shrink-0 tabular-nums text-spruce/60">{nf1.format(x.quantity ?? x.grams)} {x.unit && x.quantity ? unitLabel[x.unit] : "g"}</span>
                </li>
              ))}
            </ul>
            {missing.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {missing.map((x) => added.includes(x.name)
                  ? <span key={x.name} className="inline-flex min-h-9 items-center rounded-full bg-spruce/[0.05] px-3 text-sm text-spruce/60">{x.name} : à racheter ✓</span>
                  : <button key={x.name} type="button" onClick={() => toBuy(x.name, x.foodId)} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white px-3 text-sm font-semibold text-spruce/75 ring-1 ring-spruce/10"><Ico d={ICONS.plus} size={14} />{x.name} à racheter</button>)}
              </div>
            )}
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-semibold text-leaf">Voir les étapes</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-spruce/80">{idea.steps.map((s, k) => <li key={k}>{s}</li>)}</ol>
            </details>
            <div className="mt-4">
              {saved[i]
                ? <Link href={`/app/aliments?onglet=recettes`} className="text-sm font-semibold text-leaf underline">Enregistrée dans Mes recettes</Link>
                : <button type="button" onClick={() => save(i, idea)} className="app-press btn-primary min-h-11 !px-5">Enregistrer dans Mes recettes</button>}
            </div>
          </Card>
        );
      })}
      {left !== null && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-spruce/60">
          <span>{left} demande{left > 1 ? "s" : ""} restante{left > 1 ? "s" : ""} aujourd&apos;hui</span>
          {left > 0 && <button type="button" onClick={ask} className="font-semibold text-leaf hover:underline">D&apos;autres idées</button>}
        </div>
      )}
      <p className="text-[12px] text-spruce/50">Idées générées par IA à partir de ton frigo : vérifie les allergies et la cuisson. Les valeurs nutritives viennent de notre base d&apos;aliments.</p>
    </div>
  );
}

/**
 * "Utilisé": most of the time the food was eaten, so it goes to today's journal and comes off the fridge.
 * An item typed by hand is not tied to our foods yet: the member says once which food it is, and we remember it.
 * "Juste marquer utilisé" stays for what was cooked for someone else or thrown away.
 */
function UseItem({ item, onEaten, onJustUsed }: { item: FridgeItem; onEaten: (e: JournalEntry, meal: MealType) => Promise<void>; onJustUsed: () => Promise<void> }) {
  const linked = item.foodId !== null;
  const [food, setFood] = useState<Food | null>(null);
  const [q, setQ] = useState(item.name);
  const [hits, setHits] = useState<Food[] | null>(null);
  const [meal, setMeal] = useState<MealType>(mealNow);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (item.foodId !== null) api.food(item.foodId).then(setFood).catch(() => setError("Impossible de charger cet aliment. Vérifie ta connexion.")); }, [item.foodId]);
  useEffect(() => {
    if (linked) return;
    if (q.trim().length < 2) { setHits(null); return; }
    const t = setTimeout(() => api.searchFoods(q.trim()).then((l) => setHits(l.slice(0, 8))).catch(() => setHits([])), 250);
    return () => clearTimeout(t);
  }, [q, linked]);

  const justUsed = (
    <button type="button" onClick={onJustUsed} className="mt-2 flex min-h-12 w-full items-center justify-center rounded-full text-sm font-semibold text-spruce/70 hover:bg-spruce/[0.05]">
      Pas mangé ? Juste marquer utilisé
    </button>
  );

  if (food) return (
    <>
      <QuantityStep food={food} initial={defaultQuantity(food)} meal={meal} onMeal={setMeal} onBack={linked ? undefined : () => setFood(null)}
        onAdd={async (f, quantity, m) => {
          if (!linked) await fridgeApi.link(todayISO(), item.id, f.id);
          await onEaten(await api.addEntry({ date: todayISO(), meal: m, foodId: f.id, quantity, useFridge: true }), m);
        }} />
      {justUsed}
    </>
  );
  if (linked) return <>{error ? <ErrorNote>{error}</ErrorNote> : <Spinner />}{justUsed}</>;

  return (
    <div>
      <p className="text-sm text-spruce/70">Pour l&apos;ajouter à ton journal, dis-nous lequel c&apos;est dans notre base d&apos;aliments. On s&apos;en souviendra la prochaine fois.</p>
      <label htmlFor="use-q" className="sr-only">Chercher l&apos;aliment</label>
      <input id="use-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Lait, épinards, poulet…" autoComplete="off"
        className="mt-3 h-12 w-full rounded-2xl border border-spruce/15 bg-white px-4 outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
      {hits === null ? (q.trim().length >= 2 ? <Spinner /> : null) : hits.length === 0 ? (
        <p className="mt-3 text-sm text-spruce/65">Aucun aliment trouvé. Essaie un mot plus simple, comme « lait » ou « poulet ».</p>
      ) : (
        <ul className="mt-3 overflow-hidden rounded-2xl bg-white ring-1 ring-spruce/10" aria-label="Aliments trouvés">
          {hits.map((h) => (
            <li key={h.id} className="border-b border-spruce/[0.06] last:border-0">
              <button type="button" onClick={() => setFood(h)} className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left hover:bg-sprout/40">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{h.name}</span>
                <span className="shrink-0 text-[13px] tabular-nums text-spruce/60">{nf0.format(h.kcal * defaultQuantity(h) / h.portion)} kcal</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {justUsed}
    </div>
  );
}

/** Name (optionally linked to a food: logging it in the journal then counts as a use), quantity, place, expiry. */
function ItemForm({ item, place, onSave, onDelete }: { item: FridgeItem | null; place: FridgeLocation; onSave: (x: FridgeInput) => Promise<void>; onDelete?: () => Promise<void> }) {
  const [name, setName] = useState(item?.name ?? "");
  const [foodId, setFoodId] = useState<number | null>(item?.foodId ?? null);
  const [hits, setHits] = useState<Food[]>([]);
  const [qty, setQty] = useState(item?.quantity != null ? String(item.quantity) : "");
  const [unit, setUnit] = useState(item?.unit ?? "");
  const [loc, setLoc] = useState<FridgeLocation>(item?.location ?? place);
  const [expires, setExpires] = useState(item?.expiresOn ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (foodId || name.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => api.searchFoods(name.trim()).then((l) => setHits(l.slice(0, 5))).catch(() => setHits([])), 250);
    return () => clearTimeout(t);
  }, [name, foodId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = qty.trim() === "" ? null : Number(qty.replace(",", "."));
    if (!name.trim()) return setError("Donne un nom à l'aliment.");
    if (q !== null && (!Number.isFinite(q) || q < 0)) return setError("Quantité invalide.");
    setBusy(true); setError(null);
    try { await onSave({ name: name.trim(), foodId, quantity: q, unit: unit || null, location: loc, expiresOn: expires || null }); }
    catch (err) { setError(err instanceof Error ? err.message : "L'enregistrement n'a pas fonctionné."); }
    finally { setBusy(false); }
  }

  const input = "h-12 w-full rounded-2xl border border-spruce/15 bg-white px-4 outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15";
  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="fr-name" className="text-sm font-semibold">Aliment</label>
        <input id="fr-name" data-autofocus value={name} onChange={(e) => { setName(e.target.value); setFoodId(null); }} placeholder="Lait, épinards, poulet…" className={`mt-1.5 ${input}`} autoComplete="off" />
        {foodId && <p className="mt-1 text-xs text-leaf-dark">Lié à ta base d&apos;aliments : le noter au journal compte comme utilisé.</p>}
        {hits.length > 0 && (
          <ul className="mt-1.5 overflow-hidden rounded-2xl bg-white ring-1 ring-spruce/10">
            {hits.map((h) => (
              <li key={h.id}><button type="button" onClick={() => { setName(h.name); setFoodId(h.id); setHits([]); }} className="block min-h-11 w-full truncate px-4 py-2 text-left text-sm hover:bg-sprout/40">{h.name}</button></li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor="fr-qty" className="text-sm font-semibold">Quantité <span className="font-normal text-spruce/55">(facultatif)</span></label>
          <input id="fr-qty" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} className={`mt-1.5 ${input}`} />
        </div>
        <div className="w-36">
          <label htmlFor="fr-unit" className="text-sm font-semibold">Unité</label>
          <select id="fr-unit" value={unit} onChange={(e) => setUnit(e.target.value)} className={`mt-1.5 ${input}`}>
            {UNITS.map((u) => <option key={u} value={u}>{u || "—"}</option>)}
          </select>
        </div>
      </div>
      <fieldset>
        <legend className="text-sm font-semibold">Où</legend>
        <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-2xl bg-spruce/[0.05] p-1">
          {PLACES.filter(([k]) => k !== "toBuy").map(([k, l]) => (
            <button key={k} type="button" aria-pressed={loc === k} onClick={() => setLoc(k as FridgeLocation)}
              className={`min-h-11 rounded-xl text-sm font-semibold ${loc === k ? "bg-white text-spruce shadow-sm" : "text-spruce/60"}`}>{l}</button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-semibold">Expire</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {EXPIRY.map(([l, d]) => {
            const v = d === null ? "" : addDays(todayISO(), d);
            return <button key={l} type="button" aria-pressed={expires === v} onClick={() => setExpires(v)}
              className={`min-h-10 rounded-full px-3.5 text-sm font-semibold ${expires === v ? "bg-spruce text-white" : "bg-white text-spruce/70 ring-1 ring-spruce/10"}`}>{l}</button>;
          })}
        </div>
        <input type="date" aria-label="Date d'expiration" value={expires} onChange={(e) => setExpires(e.target.value)} className={`mt-2 ${input}`} />
      </fieldset>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="submit" disabled={busy} className="btn-primary min-h-12 w-full justify-center disabled:opacity-50">{busy ? "Enregistrement…" : "Enregistrer"}</button>
      {onDelete && <button type="button" onClick={() => onDelete()} className="min-h-11 w-full text-sm font-semibold text-[#8a2a20]">Retirer de mon frigo</button>}
    </form>
  );
}
