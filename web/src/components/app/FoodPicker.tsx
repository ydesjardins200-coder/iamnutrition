"use client";

import "./picker.css";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { BarcodeScanner } from "./BarcodeScanner";
import { LabelPhoto } from "./LabelPhoto";
import { MealPhoto } from "./MealPhoto";
import { MealText } from "./MealText";
import { useMe } from "../MeProvider";
import { useOffline } from "./Offline";
import { api, ApiError, defaultQuantity, favoritesApi, myFoodsApi, can, offered, photoApi, textApi, type Food, type MealType, type PhotoStatus, type RecentFood, type TextStatus } from "@/lib/api";
import { giBand, unitOf } from "@/lib/format";
import { ICONS, Ico, MEAL_LABEL, MEALS, nf0, nf1 } from "./ui";
import { FoodTile, GROUP_STYLE, splitFoodName } from "./FoodVisual";
import { upgradeHref } from "@/lib/carry";

export const GROUP = { Protein: "Protéines", Carb: "Glucides", Fat: "Lipides" } as const;

type Filter = "all" | "favorites" | "recent" | "mine" | "Protein" | "Carb" | "Fat";
const FILTERS: [Filter, string][] = [["all", "Tout"], ["favorites", "Favoris"], ["recent", "Récents"], ["mine", "Mes aliments"], ["Protein", "Protéines"], ["Carb", "Glucides"], ["Fat", "Lipides"]];

/** Search (or recent foods) → quantity → add. Lives inside a Sheet. */
export function FoodPicker({ meal: initialMeal, onAdd, onAddMany, start, plate }: {
  plate?: { date: string; status: { current: "empty" | "draft" | "saving" | "partial" }; finish: (queued: number) => void };
  meal: MealType; onAdd: (food: Food, quantity: number, meal: MealType) => Promise<void>;
  /** Open straight on the barcode scanner or the meal photo (quick-add menu). */
  start?: "scan" | "photo" | "phrase" | "etiquette";
  /** Several foods at once (meal photo). Without it, the photo button is hidden. */
  onAddMany?: (items: { food: Food; quantity: number; useFridge?: boolean; clientId?: string }[], meal: MealType) => Promise<void>;
}) {
  const { me } = useMe();
  const [photo, setPhoto] = useState<PhotoStatus | null>(null);
  const canPhoto = can(me, "meal-photo"), canText = can(me, "sentence");
  // Switched off on the server (no key yet): neither the feature nor its lock is shown.
  const photoOn = offered(me, "meal-photo"), labelOn = offered(me, "label"), textOn = offered(me, "sentence");
  const [photoMode, setPhotoMode] = useState(start === "photo" && !!onAddMany && canPhoto && photoOn);
  const [text, setText] = useState<TextStatus | null>(null);
  const [textMode, setTextMode] = useState(start === "phrase" && !!onAddMany && canText && textOn);
  const [labelMode, setLabelMode] = useState(start === "etiquette" && canPhoto && labelOn);
  const [q, setQ] = useState("");
  const { down } = useOffline();
  const [search, setSearch] = useState<{query:string; foods:Food[] | null} | null>(null);
  const [attempt, retry] = useState(0);
  const query = q.trim();
  const searching = query.length >= 2;
  const results = searching && search?.query === query ? search.foods : null;
  const failed = searching && search?.query === query && !search.foods;
  const [recent, setRecent] = useState<RecentFood[]>([]);
  const [picked, setPicked] = useState<{ food: Food; quantity: number } | null>(null);
  const [meal, setMeal] = useState(initialMeal);
  const [scanning, setScanning] = useState(start === "scan");
  const [filter, setFilter] = useState<Filter>("all");
  const [mine, setMine] = useState<Food[] | null>(null);
  const [favs, setFavs] = useState<Food[]>([]);

  // A first entry: no recent food, no favourite. Usual foods for the meal are proposed instead of an empty sheet.
  const [loaded, setLoaded] = useState(false);
  const [starters, setStarters] = useState<Food[]>([]);
  useEffect(() => {
    Promise.allSettled([api.recentFoods().then(setRecent), favoritesApi.list().then(setFavs)]).then(() => setLoaded(true));
  }, []);
  const firstEntry = loaded && recent.length === 0 && favs.length === 0;
  useEffect(() => {
    if (!firstEntry) return;
    setStarters([]);
    let stale = false;
    api.starterFoods(meal).then((l) => { if (!stale) setStarters(l); }).catch(() => {});
    return () => { stale = true; };
  }, [firstEntry, meal]);
  const isFav = (id: number) => favs.some((f) => f.id === id);
  async function toggleFav(f: Food) {
    const on = isFav(f.id);
    setFavs(on ? favs.filter((x) => x.id !== f.id) : [f, ...favs]);
    try { await (on ? favoritesApi.remove(f.id) : favoritesApi.add(f.id)); }
    catch { favoritesApi.list().then(setFavs).catch(() => {}); }
  }
  useEffect(() => { if (filter === "mine" && mine === null) myFoodsApi.list().then(setMine).catch(() => setMine([])); }, [filter, mine]);
  useEffect(() => {
    if (canPhoto) photoApi.status().then(setPhoto).catch(() => setPhotoMode(false));
    if (!onAddMany) return;
    if (canText) textApi.status().then(setText).catch(() => {});
  }, [onAddMany, canPhoto, canText]);
  useEffect(() => {
    if (query.length < 2) { setSearch(null); return; }
    let active = true;
    const timer = setTimeout(() => {
      api.searchFoods(query).then(foods => { if (active) setSearch({query, foods}); })
        .catch(() => { if (active) setSearch({query, foods:null}); });
    }, 220);
    return () => { active = false; clearTimeout(timer); };
  }, [query, attempt]);

  const [multiple, setMultiple] = useState(false);
  const [review, setReview] = useState(false);
  const [items, setItems] = useState<{food:Food; quantity:number; clientId:string}[]>([]);
  const [saved, setSaved] = useState(0);
  const [sending, setSending] = useState(false);
  const [interrupted, setInterrupted] = useState(false);
  /** The API refused this line for good (a food since removed): sending it again would never work, unlike a lost connection. */
  const [refused, setRefused] = useState(false);
  const [template, setTemplate] = useState<Food | null>(null);
  const [library, setLibrary] = useState(false);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const favorites = favs.filter(f=>f.mine && f.recipe);
  const queued = useRef(0);
  const total = items.reduce((sum, x) => sum + x.food.kcal * x.quantity / x.food.portion, 0);

  function changeItems(next: typeof items) {
    setItems(next);
    setTemplate(null);
    setNotice("");
    setNaming(false);
    setName("");
    if (plate) plate.status.current = next.length ? "draft" : "empty";
    if (!next.length) setReview(false);
  }

  async function keepPlate() {
    if (!plate || working || plate.status.current === "saving" || (!template && !name.trim())) return;
    plate.status.current = "saving";
    setWorking(true);
    setNotice("");
    try {
      // Creation and favouriting are separate. A retry of the heart must not create another recipe.
      let food = template;
      if (!food) {
        const recipe = await myFoodsApi.createRecipe({
          name: name.trim(), servings: 1,
          ingredients: items.map(x=>({foodId:x.food.id, quantity:x.quantity}))
        });
        food = recipe.food;
        setTemplate(food);
        setMine(null);
        setNaming(false);
      }
      const created = food;
      try {
        await favoritesApi.add(created.id);
        setFavs(previous=>[created,...previous.filter(f=>f.id!==created.id)]);
        setNotice("Ajoutée à tes favoris. Ton journal reste inchangé.");
      } catch {
        setNotice("Recette privée enregistrée dans Mes aliments. Le favori n’a pas été ajouté.");
      }
    } catch (e) {
      // A refusal says why (too many personal foods, a food since removed); a lost connection leaves a doubt.
      setNotice(e instanceof ApiError && e.status === 400 ? e.message : "Enregistrement non confirmé. Vérifie Mes aliments avant de réessayer.");
    } finally {
      plate.status.current = "draft";
      setWorking(false);
    }
  }

  async function openPlate(food:Food) {
    if (!plate || working) return;
    setWorking(true);
    setNotice("");
    try {
      const recipe = await myFoodsApi.recipe(food.id);
      const byFood = new Map<number, {food:Food; quantity:number; clientId:string}>();
      for (const row of recipe.ingredients) {
        const quantity = (byFood.get(row.food.id)?.quantity ?? 0) + row.quantity;
        byFood.set(row.food.id, {food:row.food, quantity, clientId:crypto.randomUUID()});
      }
      // Correcting a personal food makes a new version of it, and the recipe keeps the old one, which the journal refuses: take today's version.
      const gone: string[] = [];
      if (Array.from(byFood.values()).some(x=>x.food.mine)) {
        const own = await myFoodsApi.list();
        for (const [id, line] of Array.from(byFood)) {
          if (!line.food.mine || own.some(f=>f.id===id)) continue;
          byFood.delete(id);
          const now = own.find(f=>!f.recipe && f.name===line.food.name && f.unit===line.food.unit);
          if (now) byFood.set(now.id, {...line, food:now, quantity: line.quantity + (byFood.get(now.id)?.quantity ?? 0)});
          else gone.push(line.food.name);
        }
      }
      const lines = Array.from(byFood.values());
      if (!lines.length && gone.length) { setNotice("Les aliments de ce repas ne sont plus dans Mes aliments."); return; }
      if (recipe.servings !== 1 || !lines.length || lines.some(x=>x.quantity>5000)) {
        setLibrary(false);
        setPicked({food,quantity:1});
        return;
      }
      changeItems(lines);
      setTemplate(food);
      if (gone.length) setNotice(`${gone.join(", ")} : plus dans Mes aliments, laissé de côté.`);
      setLibrary(false);
      setMultiple(true);
      setReview(true);
    } catch {
      setNotice("Impossible d’ouvrir cette assiette. Réessaie dans un instant.");
    } finally { setWorking(false); }
  }

  if (library && plate) return <div className="iam-saved">
    <button type="button" className="plate-back" disabled={working} onClick={()=>{setLibrary(false);setNotice("");}}><Ico d={ICONS.chevL} size={16}/>Retour à la recherche</button>
    <h3>Mes repas favoris</h3>
    <p>Ajuste les ingrédients de ton assiette sans changer l’original. Pour une recette de plusieurs portions, choisis la quantité à noter.</p>
    {notice && <p role="status">{notice}</p>}
    {favorites.map(f=><button type="button" className="iam-saved-row" key={f.id} disabled={working} onClick={()=>openPlate(f)}>
      <Ico d={ICONS.heart} size={20} className="fill-current"/>
      <span><b>{f.name}</b><small>{nf0.format(f.kcal)} kcal par portion</small></span>
      <Ico d={ICONS.chevR} size={18}/>
    </button>)}
    <Link href="/app/aliments">Gérer mes recettes</Link>
  </div>;

  async function confirmPlate(rows = items) {
    if (!plate || plate.status.current === "saving" || !rows.length) return;
    plate.status.current = "saving";
    setSending(true);
    setInterrupted(false);
    setRefused(false);
    try {
      for (let i = saved; i < rows.length; i++) {
        const { food, quantity, clientId } = rows[i];
        // Retry an uncertain write with the same id; never send a confirmed row again.
        const entry = await api.addEntry({date: plate.date, meal, foodId: food.id, quantity}, clientId);
        if (entry.pending) queued.current++;
        setSaved(i + 1);
      }
      plate.status.current = "empty";
      plate.finish(queued.current);
    } catch (e) {
      plate.status.current = "partial";
      setRefused(e instanceof ApiError && e.status === 400);
      setInterrupted(true);
      setSending(false);
    }
  }

  /** Leaves out the refused line and goes on with the others. What is already in the journal stays. */
  function dropRefused() {
    if (!plate) return;
    const left = items.filter((_, i) => i !== saved);
    setRefused(false);
    setInterrupted(false);
    if (saved === 0) { changeItems(left); return; }
    setItems(left);
    if (left.length > saved) { void confirmPlate(left); return; }
    plate.status.current = "empty";
    plate.finish(queued.current);
  }

  if (picked && multiple) return <QuantityStep food={picked.food} initial={picked.quantity} meal={meal}
    showMeal={false} onMeal={setMeal} onBack={()=>setPicked(null)} backLabel="Retour à mon assiette"
    submitLabel="Garder cette portion" onAdd={async (food, quantity)=>{
      changeItems(items.map(x=>x.food.id === food.id ? {...x, quantity} : x));
      setPicked(null);
    }} />;

  if (review && plate) return <div className="iam-plate" aria-busy={working}>
    {!sending && !interrupted && <button disabled={working} className="plate-back" onClick={()=>setReview(false)} type="button"><Ico d={ICONS.chevL} size={17}/>Ajouter d’autres aliments</button>}
    <div className="plate-total">
      <p>Mon assiette · {MEAL_LABEL[meal]}</p>
      <strong>{nf0.format(total)} <small>kcal</small></strong>
      <div>{([["Protéines","proteinG"],["Glucides","carbG"],["Lipides","fatG"]] as const).map(([label,key])=>
        <span key={key}>{label}<b>{nf1.format(items.reduce((sum,x)=>sum+x.food[key]*x.quantity/x.food.portion,0))} g</b></span>)}</div>
    </div>
    {!sending && !interrupted && <MealChips value={meal} onChange={setMeal}/>}
    <p className="my-3 text-sm font-semibold">{sending || interrupted ? `${saved} sur ${items.length} pris en compte` : "Touche un aliment pour ajuster sa portion."}</p>
    <ul>{items.map(({food,quantity},i)=><li key={food.id}>
      <button type="button" disabled={working || sending || interrupted} onClick={()=>setPicked({food,quantity})} aria-label={`Modifier la portion de ${food.name}`}>
        <FoodTile group={food.group} image={food.imageUrl} size={48}/>
        <span><b>{food.name}</b><small>{nf1.format(quantity)} {unitOf(food)} · {nf0.format(food.kcal*quantity/food.portion)} kcal</small></span>
        {i < saved && <Ico d={ICONS.check} size={18}/>}
      </button>
      {!sending && !interrupted && <button type="button" disabled={working} aria-label={`Enlever ${food.name} de mon assiette`} onClick={()=>changeItems(items.filter(x=>x.food.id!==food.id))}><Ico d={ICONS.trash} size={18}/></button>}
    </li>)}</ul>
    {!sending && !interrupted && <div className="iam-save">
      {template && <p><b>{template.name}</b> · Recette privée</p>}
      {template ? (!isFav(template.id) && <button type="button" disabled={working} onClick={keepPlate}>Ajouter aux favoris</button>) :
        items.some(i=>i.food.recipe) || items.length > 40 ? <p>Les favoris acceptent jusqu’à 40 aliments, sans recette imbriquée.</p> :
        naming ? <form onSubmit={e=>{e.preventDefault();void keepPlate();}}>
          <label>Nom du repas<input maxLength={120} value={name} onChange={e=>setName(e.target.value)} placeholder="Mon dîner de semaine" disabled={working}/></label>
          <p>Une portion privée dans Mes aliments. Rien ne sera ajouté au journal.</p>
          <div><button type="button" disabled={working} onClick={()=>{setNaming(false);setNotice("");}}>Annuler</button>
          <button type="submit" disabled={working || !name.trim()}>{working ? "Sauvegarde…" : "Sauvegarder"}</button></div>
        </form> : <button type="button" onClick={()=>setNaming(true)}><Ico d={ICONS.heart} size={18}/>Garder ce repas en favori</button>}
      {notice && <p role="status">{notice}</p>}
    </div>}
    {refused && <p role="alert" className="my-3 text-sm"><b>{items[saved]?.food.name}</b> n’est plus disponible.{saved > 0 && " Les aliments déjà confirmés sont conservés."}</p>}
    {interrupted && !refused && <p role="alert" className="my-3 text-sm">Enregistrement interrompu. Reprends à partir de {items[saved]?.food.name}. Les aliments déjà confirmés sont conservés.</p>}
    <button type="button" disabled={sending || working || naming} onClick={() => (refused ? dropRefused() : void confirmPlate())} className="plate-confirm">
      {sending ? "Enregistrement…" : refused ? "Continuer sans cet aliment" : interrupted ? "Reprendre l’enregistrement" : "Ajouter au journal"}
    </button>
  </div>;

  if (picked) return <QuantityStep food={picked.food} initial={picked.quantity} meal={meal} onMeal={setMeal} onBack={() => setPicked(null)} onAdd={onAdd} />;
  if (textMode && onAddMany) return <MealText meal={meal} onCancel={() => setTextMode(false)} onAddMany={onAddMany} />;
  if (labelMode) return <LabelPhoto consented={photo?.consented ?? false} onCancel={() => setLabelMode(false)} onFood={(food, quantity) => { setLabelMode(false); setPicked({ food, quantity }); }} />;
  if (photoMode && onAddMany && !photo) return <div>
    <p role="status">Préparation de la photo…</p>
    <button type="button" className="min-h-11 font-bold" onClick={() => setPhotoMode(false)}>Recherche par nom</button>
  </div>;
  if (photoMode && onAddMany && photo?.enabled) return <MealPhoto meal={meal} allowance={photo.remainingToday} consented={photo.consented} onCancel={() => setPhotoMode(false)} onAddMany={onAddMany} />;
  if (scanning) return <BarcodeScanner onCancel={() => setScanning(false)} onFood={(f) => { setScanning(false); setPicked({ food: f, quantity: defaultQuantity(f) }); }} />;

  // The proposals show only while nothing is typed: once a search is on its way, they would be stale rows to tap by mistake.
  const proposing = firstEntry && starters.length > 0 && !q.trim();
  // Favorites first: in search results, and above recent foods when nothing is typed.
  const favFirst = (l: Food[]) => [...l.filter((f) => isFav(f.id)), ...l.filter((f) => !isFav(f.id))];
  const idle = [...favs, ...recent.map((r) => r.food).filter((f) => !isFav(f.id))];
  const base = filter === "recent" ? recent.map((r) => r.food).filter(f => !results || results.some(x => x.id === f.id))
    : filter === "favorites" ? (results ? results.filter((f) => isFav(f.id)) : favs)
    : filter === "mine" ? (results ? results.filter((f) => f.mine) : mine ?? [])
    : results ? favFirst(results) : idle.length ? idle : proposing ? starters : idle;
  const list = (query && !results) ? [] : filter === "Protein" || filter === "Carb" || filter === "Fat" ? base.filter((f) => f.group === filter) : base;
  const heading = query.length === 1 ? "Tape encore une lettre" : failed ? "Recherche indisponible" : searching && !results ? "Recherche…" : results ? `${list.length} résultat${list.length > 1 ? "s" : ""}`
    : filter === "mine" ? "Mes aliments" : filter === "favorites" ? "Favoris"
    : filter === "recent" ? "Récents" : favs.length && recent.length ? "Favoris et récents" : favs.length ? "Favoris" : recent.length ? "Récents" : proposing ? "Pour commencer" : "Commence à taper pour chercher";
  return (
    <div className="iam-picker">
      <MealChips value={meal} onChange={setMeal} />
      {plate && !multiple && favorites.length > 0 && <button type="button" className="plate-mode" onClick={()=>setLibrary(true)}><Ico d={ICONS.heart} size={18}/>Mes repas favoris ({favorites.length})</button>}
      {plate && <button type="button" className="plate-mode" aria-pressed={multiple} onClick={()=>{
        if (multiple && items.length && !window.confirm("Effacer cette sélection et revenir à l’ajout simple?")) return;
        changeItems([]); setMultiple(!multiple);
      }}><Ico d={multiple ? ICONS.check : ICONS.plus} size={18}/>{multiple ? "Sélection multiple · Quitter" : "Composer une assiette"}</button>}
      <div className="iam-finder flex gap-2">
      <div className="relative min-w-0 flex-1"><label className="relative block">
        <span className="sr-only">Rechercher un aliment</span>
        <Ico d={ICONS.search} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-spruce/45" />
        <input data-autofocus value={q} onChange={(e) => { setQ(e.target.value); }} placeholder="Poulet, riz brun, pomme…" autoComplete="off" enterKeyHint="search"
          className="h-[52px] w-full rounded-2xl border border-spruce/15 bg-white pl-12 pr-10 text-base outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
      </label>
      {q && <button type="button" className="iam-clear" aria-label="Effacer la recherche" onClick={e=>{setQ(""); e.currentTarget.parentElement?.querySelector("input")?.focus();}}>×</button>}</div>
      {!multiple && <button type="button" onClick={() => setScanning(true)} aria-label="Scanner un code-barres" title="Scanner un code-barres"
        className="app-press grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl border border-spruce/15 bg-white text-spruce hover:border-leaf hover:text-leaf"><Ico d={ICONS.barcode} size={22} /></button>}
      {!multiple && photo?.enabled && photoOn && onAddMany && (
        <button type="button" onClick={() => setPhotoMode(true)} aria-label="Photo du repas" title="Photo du repas"
          className="app-press grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl border border-spruce/15 bg-white text-spruce hover:border-leaf hover:text-leaf"><Ico d={ICONS.camera} size={22} /></button>
      )}
      {!multiple && photo?.enabled && labelOn && (
        <button type="button" onClick={() => setLabelMode(true)} aria-label="Photo de l'étiquette (valeur nutritive)" title="Photo de l'étiquette"
          className="app-press grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl border border-spruce/15 bg-white text-spruce hover:border-leaf hover:text-leaf"><Ico d={ICONS.form} size={22} /></button>
      )}
      </div>
      {!multiple && onAddMany && !q && textOn && (canText ? text?.enabled : true) && (
        canText ? (
          <button type="button" onClick={() => setTextMode(true)}
            className="app-press group mt-3 flex w-full items-center gap-3 overflow-hidden rounded-[20px] bg-[linear-gradient(120deg,#123a2c,#1f5a47_70%,#2f7a4f)] p-3 pr-4 text-left text-white shadow-[0_14px_30px_-20px_rgba(18,55,42,.8)]">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-spruce"><Ico d={ICONS.mic} size={21} /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Dis-le en une phrase</span>
              <span className="block truncate text-[13px] text-white/70">« 2 œufs, une rôtie et un café »</span>
            </span>
            <Ico d={ICONS.sparkle} size={18} className="shrink-0 text-[#a6dc8c] transition-transform group-hover:rotate-12" />
          </button>
        ) : (
          <Link href={upgradeHref("phrase", "/app/journal?ajouter=1&mode=phrase")} className="app-press mt-3 flex w-full items-center gap-3 rounded-[20px] border border-dashed border-spruce/20 bg-white/70 p-3 pr-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sprout text-leaf-dark"><Ico d={ICONS.mic} size={21} /></span>
            <span className="min-w-0 flex-1"><span className="block font-bold">Dis-le en une phrase</span><span className="block text-[13px] text-spruce/60">Avec Premium : parle, on note tout.</span></span>
            <Ico d={ICONS.lock} size={17} className="shrink-0 text-spruce/45" />
          </Link>
        )
      )}
      <div role="group" aria-label="Filtrer" className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
            className={`app-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors ${filter === k ? "bg-spruce text-white" : "border border-spruce/12 bg-white text-spruce hover:border-leaf/40"}`}>
            {(k === "Protein" || k === "Carb" || k === "Fat") && <span className="h-2 w-2 rounded-full" style={{ background: GROUP_STYLE[k].fg }} />}{label}
          </button>
        ))}
      </div>
      {down && <p role="status" className="mt-3 rounded-xl bg-[#fdf1dc] px-3 py-2 text-[13px] text-[#5c3a0a]">Hors ligne : la recherche se fait dans les aliments que tu as déjà vus sur cet appareil.</p>}
      {failed && <button type="button" className="mt-2 min-h-11 font-bold underline" onClick={()=>{setSearch(null);retry(x=>x+1);}}>Réessayer la recherche</button>}
      <p role="status" className="mt-3 text-xs font-bold uppercase tracking-[0.08em] text-spruce/55">{heading}</p>
      {multiple && results?.length === 0 && <p className="mt-3 text-sm">Aucun aliment trouvé. Essaie un autre mot.</p>}
      {!multiple && results && results.length === 0 && (
        <p className="mt-3 text-sm text-spruce/65">Aucun aliment trouvé. Essaie un autre mot (ex. « poulet » plutôt que « poitrine de poulet grillée »), ou{" "}
          <Link href={`/app/aliments?nouveau=1&nom=${encodeURIComponent(q.trim())}`} className="font-semibold text-leaf">crée « {q.trim()} » dans Mes aliments</Link>.</p>
      )}
      {results && results.length > 0 && list.length === 0 && <p className="mt-3 text-sm text-spruce/65">Aucun résultat dans ce filtre.</p>}
      {!query && filter === "favorites" && favs.length === 0 && <p className="mt-3 text-sm text-spruce/65">Touche le cœur à côté d&apos;un aliment pour l&apos;ajouter à tes favoris. Ils apparaîtront ici et en premier dans la recherche.</p>}
      {list.length > 0 && (
        <ul className="iam-food-list">
          {list.map((f) => {
            const last = recent.find((r) => r.food.id === f.id);
            const n = splitFoodName(f.name);
            const selected = items.find(x=>x.food.id===f.id);
            const quantity = selected?.quantity ?? last?.lastQuantity ?? defaultQuantity(f);
            const amount = quantity === defaultQuantity(f) ? shownAmount(f) : nf1.format(quantity)+" "+unitOf(f);
            const energy = nf0.format(f.kcal * quantity / f.portion);
            return (
              <li key={f.id} className="flex items-center border-b border-spruce/[0.06] last:border-0">
                <button type="button" onClick={() => toggleFav(f)} aria-pressed={isFav(f.id)} aria-label={isFav(f.id) ? "Retirer des favoris" : "Ajouter aux favoris"}
                  className={`grid h-11 w-10 shrink-0 place-items-center pl-1.5 ${isFav(f.id) ? "text-[#c2453a]" : "text-spruce/30 hover:text-[#c2453a]"}`}>
                  <Ico d={ICONS.heart} size={19} className={isFav(f.id) ? "fill-current" : ""} />
                </button>
                <button type="button" aria-pressed={multiple ? !!selected : undefined} onClick={()=>{
                  if (!multiple) return setPicked({food:f, quantity});
                  changeItems(selected ? items.filter(x=>x.food.id!==f.id) : [...items,{food:f, quantity, clientId:crypto.randomUUID()}]);
                }} aria-label={`${f.name}${f.mine ? (f.recipe ? ", Recette" : ", Perso") : ""}, ${amount}, ${energy} kcal`}
                  className="flex min-h-[64px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-1.5 pr-2.5 text-left transition-colors hover:bg-sprout/30">
                  <FoodTile group={f.group} image={f.imageUrl} size={54} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="line-clamp-2 font-bold leading-snug">{n.title}</span>
                      {f.mine && <span className="shrink-0 rounded-full bg-sprout px-1.5 py-0.5 text-[11px] font-bold text-[#235c26]">{f.recipe ? "Recette" : "Perso"}</span>}
                      {last && results && <span className="shrink-0 rounded-full bg-[#eef5fb] px-1.5 py-0.5 text-[11px] font-bold text-[#1d4f7a]">Récent</span>}
                    </div>
                    {n.detail && <div className="line-clamp-2 text-[13px] text-spruce/70">{n.detail}</div>}
                    <div className="text-[13px] text-spruce/75">{amount}{f.glycemicIndex != null ? ` · IG ${giBand(f.glycemicIndex)}` : ""}</div>
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums">{energy}<span className="font-medium text-spruce/55"> kcal</span></span>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sprout text-leaf-dark"><Ico d={ICONS.plus} size={18} /></span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {multiple && items.length > 0 && <button type="button" className="plate-confirm" onClick={e=>{e.currentTarget.parentElement?.parentElement?.scrollTo(0,0);setReview(true);}}>
        <span>Voir mon assiette ({items.length})</span><span>{nf0.format(total)} kcal</span></button>}
      {!multiple && <Link href="/app/aliments" className="mt-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf">Mes aliments et recettes<Ico d={ICONS.chevR} size={16} /></Link>}
    </div>
  );
}

/** List rows show the serving when the food has one ("1 poitrine (212 g)"), else the reference portion. */
const shownAmount = (f: Food) => f.servingQuantity ? `${f.servingLabel ?? "1 portion"} (${nf1.format(f.servingQuantity)} ${unitOf(f)})` : `${nf1.format(f.portion)} ${unitOf(f)}`;

/** Sodium, saturated fat and sugars for the chosen quantity, when the food has them. */
function Extras({ food, quantity }: { food: Food; quantity: number }) {
  const r = quantity / food.portion;
  const parts = [
    food.sodiumMg != null && `Sodium ${nf0.format(food.sodiumMg * r)} mg`,
    food.satFatG != null && `Gras saturés ${nf1.format(food.satFatG * r)} g`,
    food.sugarG != null && `Sucres ${nf1.format(food.sugarG * r)} g`,
    food.glycemicIndex != null && `Indice glycémique ${giBand(food.glycemicIndex)} (${food.glycemicIndex})`,
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return <p className="mt-2 text-center text-[13px] text-spruce/65" aria-live="polite">{parts.join(" · ")}</p>;
}

export function MealChips({ value, onChange }: { value: MealType; onChange: (m: MealType) => void }) {
  return (
    <fieldset className="mt-5">
      <legend className="text-xs font-semibold uppercase tracking-[0.08em] text-spruce/50">Repas</legend>
      <div className="mt-2 grid grid-cols-4 gap-1 rounded-2xl bg-spruce/[0.05] p-1">
        {MEALS.map((m) => (
          <button key={m} type="button" aria-pressed={value === m} onClick={() => onChange(m)}
            className={`min-h-10 rounded-xl text-[13px] font-semibold ${value === m ? "bg-white text-spruce shadow" : "text-spruce/60"}`}>{MEAL_LABEL[m]}</button>
        ))}
      </div>
    </fieldset>
  );
}

/** Quantity with portion shortcuts and live nutrients. Shared by "add" and "edit". */
export function QuantityStep({ food, initial, meal, onMeal, onBack, backLabel, onAdd, submitLabel, onDelete, showMeal = true, deleteLabel = "Retirer du journal" }: {
  food: Food; initial: number; meal: MealType; onMeal: (m: MealType) => void; onBack?: () => void; backLabel?: string;
  onAdd: (food: Food, quantity: number, meal: MealType) => Promise<void>; submitLabel?: string; onDelete?: () => Promise<void>;
  showMeal?: boolean; deleteLabel?: string;
}) {
  const [qty, setQty] = useState(String(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = Math.round(Number(qty.replace(",", ".")) * 100) / 100;
  const valid = Number.isFinite(n) && n >= 0.01 && n <= 5000;
  const ratio = valid ? n / food.portion : 0;
  const nut = useMemo(() => ({ kcal: food.kcal * ratio, p: food.proteinG * ratio, c: food.carbG * ratio, f: food.fatG * ratio }), [food, ratio]);
  const serving = food.servingQuantity ?? null;
  const servingName = food.servingLabel ?? "1 portion";
  const step = serving ?? (food.unit === "Unit" ? 1 : food.portion / 2);
  // Package serving (scanned product): shortcuts in servings, plus the 100 g reference.
  const shortcuts: [number, string][] = serving
    ? [[serving, servingName], [serving * 2, "2×"], [serving * 3, "3×"], [food.portion, `${nf1.format(food.portion)} ${unitOf(food)}`]]
    : [0.5, 1, 1.5, 2].map((k) => [food.portion * k, k === 1 ? "1 portion" : `${nf1.format(k)}×`]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true); setError(null);
    try { await onAdd(food, Math.round(n * 100) / 100, meal); }
    catch { setError("L'enregistrement n'a pas fonctionné. Réessaie."); setBusy(false); }
  }

  return (
    <form className="iam-portion" onSubmit={submit}>
      {onBack && <button type="button" onClick={onBack} className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />{backLabel ?? "Retour à la recherche"}</button>}
      <div className="flex items-center gap-3">
        <FoodTile group={food.group} image={food.imageUrl} size={80} />
        <div className="min-w-0">
          <h3 className="font-display text-xl font-bold leading-snug">{food.name}</h3>
          <p className="text-sm text-spruce/60">{serving
            ? <>Portion : {servingName} ({nf1.format(serving)} {unitOf(food)})</>
            : <>Portion de référence : {nf1.format(food.portion)} {unitOf(food)}</>}</p>
        </div>
      </div>

      <label htmlFor="qty" className="mt-5 block text-sm font-bold">Quantité ({unitOf(food)})</label>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" aria-label="Diminuer" disabled={!valid || n - step < 0.00999} onClick={() => setQty(String(Math.round((n - step) * 100) / 100))} className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-spruce/15 bg-white text-xl font-bold">−</button>
        <input id="qty" data-autofocus inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} aria-invalid={!valid}
          className="h-12 w-full rounded-2xl border border-spruce/15 bg-white text-center text-lg font-bold tabular-nums outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
        <button type="button" aria-label="Augmenter" disabled={valid && n + step > 5000} onClick={() => setQty(String(Math.round(((valid ? n : 0) + step) * 100) / 100))} className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-spruce/15 bg-white text-xl font-bold">+</button>
      </div>
      {!valid && <p className="mt-2 text-sm" role="alert">Entre une quantité de 0,01 à 5 000 {unitOf(food)}.</p>}
      {serving && valid && <p className="mt-1.5 text-center text-sm text-spruce/60" aria-live="polite">= {nf1.format(n / serving)} × {servingName}</p>}
      <div className="mt-2 flex gap-2">
        {shortcuts.map(([q, label]) => (
          <button key={label} type="button" aria-pressed={valid && n === Math.round(q * 100) / 100} onClick={() => setQty(String(Math.round(q * 100) / 100))}
            className="min-h-10 min-w-0 flex-1 truncate rounded-xl bg-spruce/[0.05] px-1.5 text-sm font-semibold text-spruce/75 hover:bg-sprout">{label}</button>
        ))}
      </div>

      <div className="mt-5 flex items-center gap-4 rounded-[22px] bg-spruce px-4 py-3.5 text-white" aria-live="polite">
        <div className="shrink-0 pr-4 [border-right:1px_solid_rgb(255_255_255/.12)]">
          <div className="font-display text-[1.9rem] font-bold leading-none tabular-nums">{nf0.format(nut.kcal)}</div>
          <div className="mt-1 text-[12px] text-white/70">kcal</div>
        </div>
        <div className="grid flex-1 grid-cols-3 gap-2 text-center">
          {([["Prot.", nut.p, "#9ad48f"], ["Gluc.", nut.c, "#f2b75a"], ["Lip.", nut.f, "#cfa8da"]] as const).map(([l, v, c]) => (
            <div key={l}>
              <div className="font-display text-lg font-bold tabular-nums">{nf0.format(v)}<span className="text-[12px] font-semibold text-white/60"> g</span></div>
              <div className="mt-0.5 flex items-center justify-center gap-1 text-[11px] text-white/70"><span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />{l}</div>
            </div>
          ))}
        </div>
      </div>
      <Extras food={food} quantity={valid ? n : 0} />

      {showMeal && <MealChips value={meal} onChange={onMeal} />}
      {error && <p role="alert" className="mt-4 text-sm text-[#8a2a20]">{error}</p>}
      <button type="submit" disabled={!valid || busy} className="btn-primary mt-5 min-h-[54px] w-full justify-center text-[17px] disabled:opacity-50">
        {busy ? "Enregistrement…" : submitLabel ?? (meal === "Snack" ? "Ajouter aux collations" : `Ajouter au ${MEAL_LABEL[meal].toLowerCase()}`)}
      </button>
      {onDelete && (
        <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { await onDelete(); } catch { setError("La suppression n'a pas fonctionné."); setBusy(false); } }}
          className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-[#a3321f] hover:bg-[#fbeceb]">
          <Ico d={ICONS.trash} size={16} />{deleteLabel}
        </button>
      )}
    </form>
  );
}
