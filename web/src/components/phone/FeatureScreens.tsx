/**
 * Animated mockups of the 9 features (lightbox of the "9 fonctionnalités" section).
 * Animations in CSS (`fx-*` classes, globals.css), restarted by remounting (key) on each opening.
 * Values come from the Canadian Nutrient File / the engine; nothing promises features that do not exist:
 * features marked `soon` are presented as upcoming.
 */
import { BrandPhone } from "./BrandPhone";

const Card = ({ children, className = "", style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) => (
  <div className={`rounded-2xl bg-white p-3 shadow-[0_6px_16px_-10px_rgba(18,55,42,.35)] ring-1 ring-spruce/5 ${className}`} style={style}>{children}</div>
);

/* 1. Food scan (upcoming) */
export function ScanMock() {
  return (
    <BrandPhone dark title="Scanner un aliment" subtitle="Bientôt dans l'app">
      <div className="relative mt-1 flex-1 overflow-hidden rounded-3xl bg-[radial-gradient(circle_at_50%_40%,#2a4a3c,#0b1f17)]">
        {/* Product in the viewfinder */}
        <div className="absolute left-1/2 top-[22%] h-40 w-32 -translate-x-1/2 rounded-2xl bg-[linear-gradient(160deg,#f3efe6,#d9d2c3)] shadow-2xl">
          <div className="mx-auto mt-5 h-3 w-16 rounded-full bg-[#3e8e41]/70" />
          <div className="mx-auto mt-2 h-2 w-20 rounded-full bg-spruce/25" />
          <div className="absolute inset-x-5 bottom-5 flex h-10 items-end gap-[2px]" aria-hidden>
            {[3, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2, 3, 1, 2, 1, 3, 2].map((w, i) => <span key={i} className="h-full bg-spruce" style={{ width: w }} />)}
          </div>
        </div>
        {/* Frame + scan line */}
        <div className="absolute inset-x-8 top-[18%] h-48">
          {["left-0 top-0 border-l-4 border-t-4 rounded-tl-xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-xl", "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-xl", "bottom-0 right-0 border-b-4 border-r-4 rounded-br-xl"].map((c) => (
            <span key={c} className={`absolute h-7 w-7 border-[#9fdc76] ${c}`} />
          ))}
          <span className="fx-scan absolute inset-x-2 h-[3px] rounded-full bg-[#9fdc76] shadow-[0_0_14px_4px_rgba(159,220,118,.7)]" />
        </div>
        {/* Result */}
        <div className="fx-rise absolute inset-x-3 bottom-3 rounded-2xl bg-white p-3 text-spruce" style={{ animationDelay: "1.6s" }}>
          <div className="flex items-center justify-between">
            <span className="font-semibold">Yogourt grec, nature, 2 %</span>
            <span className="rounded-full bg-sprout px-2 py-0.5 text-[10px] font-semibold text-[#235c26]">Trouvé</span>
          </div>
          <div className="mt-1 text-[10px] text-spruce/70">Portion 175 ml · 115 kcal</div>
          <div className="mt-2 rounded-xl bg-leaf py-1.5 text-center text-[11px] font-semibold text-white">Ajouter au déjeuner</div>
        </div>
      </div>
    </BrandPhone>
  );
}

/* 2. Local foods (Canadian Nutrient File) */
const FOODS = [
  // Values from the food database (aliments_dom.csv, Canadian Nutrient File).
  { n: "Pomme avec pelure (7 cm diam)", s: "1 unité", k: 72 },
  { n: "Pomme de terre au four, chair et pelure", s: "1 unité", k: 161 },
  { n: "Purée de pommes, non sucrée", s: "125 ml", k: 55 },
  { n: "Jus de pomme, prêt-à-boire", s: "125 ml", k: 59 },
];
export function FoodsMock() {
  return (
    <BrandPhone title="Ajouter un aliment" subtitle="Fichier canadien sur les éléments nutritifs" tab="today">
      <div className="flex items-center gap-2 rounded-2xl bg-white px-3 py-2.5 ring-2 ring-leaf/40">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <span className="fx-type overflow-hidden whitespace-nowrap font-medium">pomme</span>
        <span className="fx-caret ml-[-6px] h-4 w-[2px] bg-leaf" />
      </div>
      <div className="flex gap-1.5 text-[10px]">
        {["Tout", "Fruits", "Légumes", "Produits laitiers"].map((c, i) => (
          <span key={c} className={`rounded-full px-2.5 py-1 ${i === 0 ? "bg-spruce text-white" : "bg-white text-spruce/70 ring-1 ring-spruce/10"}`}>{c}</span>
        ))}
      </div>
      {FOODS.map((f, i) => (
        <Card key={f.n} className="fx-rise flex items-center justify-between !py-2.5" style={{ animationDelay: `${0.9 + i * 0.15}s` }}>
          <div className="min-w-0">
            <div className="truncate font-semibold">{f.n}</div>
            <div className="text-[10px] text-spruce/70">{f.s}</div>
          </div>
          <span className="ml-2 shrink-0 font-semibold tabular-nums">{f.k} kcal</span>
        </Card>
      ))}
      <div className="mt-auto text-center text-[10px] text-spruce/70">Recherche sans accents · valeurs par portion</div>
    </BrandPhone>
  );
}

/* 3. Recipes (upcoming) */
export function RecipesMock() {
  return (
    <BrandPhone title="Recettes" subtitle="Bientôt dans l'app" tab="plan">
      <div className="fx-rise relative h-36 overflow-hidden rounded-3xl bg-[radial-gradient(circle_at_30%_30%,#f6c25e,#e9a23b_40%,#a85e17)]">
        <div className="absolute -right-6 -top-6 h-28 w-28 rounded-full bg-white/25" />
        <div className="absolute bottom-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-semibold">25 min · 2 portions</div>
        <svg className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/90" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="M5 11h14a7 7 0 0 1-14 0Z" /><path d="M9 7c0-1.5 1-2 1-3M13 7c0-1.5 1-2 1-3" /></svg>
      </div>
      <div className="fx-rise" style={{ animationDelay: ".25s" }}>
        <div className="font-display text-[15px] font-bold">Bol de saumon, quinoa et légumes</div>
        <div className="text-[10px] text-spruce/70">Adaptée à tes cibles</div>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {[["Protéines", "#e3f2df", "#235c26"], ["Glucides", "#fcefd6", "#7a4c0c"], ["Lipides", "#efe6f2", "#5a3b65"]].map(([l, bg, fg], i) => (
          <div key={l} className="fx-pop rounded-xl px-2 py-2 text-center" style={{ background: bg, color: fg, animationDelay: `${0.45 + i * 0.12}s` }}>
            <div className="text-[10px] font-semibold">{l}</div>
          </div>
        ))}
      </div>
      <Card className="fx-rise !py-2.5" style={{ animationDelay: ".8s" }}>
        <div className="font-semibold">Ingrédients</div>
        <ul className="mt-1 space-y-0.5 text-[11px] text-spruce/70">
          <li>• Saumon de l&apos;Atlantique</li><li>• Quinoa cuit</li><li>• Brocoli, poivron, épinards</li>
        </ul>
      </Card>
      <div className="fx-rise mt-auto rounded-2xl bg-spruce py-2 text-center text-[11px] font-semibold text-white" style={{ animationDelay: "1s" }}>Ajouter à mon plan</div>
    </BrandPhone>
  );
}

/* 4. Water and sleep */
export function HabitsMock() {
  return (
    <BrandPhone title="Eau et sommeil" subtitle="Aujourd'hui" tab="today">
      <Card>
        <div className="flex items-baseline justify-between">
          <span className="font-semibold">Eau</span>
          <span className="text-[11px] tabular-nums text-spruce/70"><b className="text-spruce">6</b> / 8 verres</span>
        </div>
        <div className="mt-2 grid grid-cols-8 gap-1">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="relative h-9 overflow-hidden rounded-b-lg rounded-t-sm border-2 border-[#7fb7d6]/60">
              {i < 6 && <span className="fx-fill absolute inset-x-0 bottom-0 bg-[linear-gradient(180deg,#9fd3ee,#4f9cc8)]" style={{ animationDelay: `${0.2 + i * 0.18}s` }} />}
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <div className="flex items-baseline justify-between">
          <span className="font-semibold">Sommeil</span>
          <span className="text-[11px] text-spruce/70">Cible 7–9 h</span>
        </div>
        <div className="mt-2 flex h-20 items-end gap-2">
          {[["L", 7.2], ["M", 6.5], ["M", 7.8], ["J", 8.1], ["V", 6.9], ["S", 8.6], ["D", 7.5]].map(([d, h], i) => (
            <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className={`fx-grow block w-full rounded-md ${Number(h) >= 7 ? "bg-[linear-gradient(180deg,#a881b3,#7d5a86)]" : "bg-[#d9c9de]"}`}
                style={{ height: `${(Number(h) / 9) * 52}px`, animationDelay: `${0.4 + i * 0.1}s` }} />
              <span className="text-[9px] text-spruce/70">{d}</span>
            </div>
          ))}
        </div>
      </Card>
      <div className="fx-rise flex items-center gap-2 rounded-2xl bg-sprout/70 p-3 text-[11px]" style={{ animationDelay: "1.4s" }}>
        <span className="text-base" aria-hidden>🌿</span> 5 nuits sur 7 dans ta cible cette semaine.
      </div>
    </BrandPhone>
  );
}

/* 5. Reminders (upcoming) */
const NOTIFS = [
  { t: "8 h 00", m: "Déjeuner : vise 25 à 30 g de protéines." },
  { t: "10 h 30", m: "Un verre d'eau? Tu es à 2 sur 8." },
  { t: "18 h 00", m: "Souper : ajoute des légumes à ton assiette." },
  { t: "22 h 30", m: "Bientôt l'heure de dormir. Cible : 7 à 9 h." },
];
export function RemindersMock() {
  return (
    <BrandPhone dark>
      <div className="mt-6 text-center">
        <div className="font-display text-5xl font-bold tabular-nums">9:41</div>
        <div className="text-[11px] text-white/60">mercredi 21 octobre</div>
      </div>
      <div className="mt-5 flex flex-col gap-2">
        {NOTIFS.map((n, i) => (
          <div key={n.t} className="fx-drop flex gap-2.5 rounded-2xl bg-white/12 p-2.5 backdrop-blur" style={{ animationDelay: `${0.3 + i * 0.45}s` }}>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-leaf text-[10px] font-extrabold">IAM</span>
            <div className="min-w-0">
              <div className="flex justify-between text-[10px] text-white/55"><span className="font-semibold text-white/85">I AM NUTRITION</span><span>{n.t}</span></div>
              <div className="text-[11px] leading-snug">{n.m}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-auto text-center text-[10px] text-white/40">Bientôt dans l&apos;app</div>
    </BrandPhone>
  );
}

/* 6. Goals */
export function GoalsMock() {
  return (
    <BrandPhone title="Mon objectif" subtitle="Perte de poids · 12 semaines" tab="progress">
      <div className="grid grid-cols-3 gap-1 rounded-full bg-white p-1 text-[10px] ring-1 ring-spruce/10">
        {["Perdre", "Maintenir", "Prendre"].map((g, i) => <span key={g} className={`rounded-full py-1 text-center ${i === 0 ? "bg-spruce font-semibold text-white" : "text-spruce/70"}`}>{g}</span>)}
      </div>
      <Card>
        <div className="flex items-end justify-between">
          <div><div className="text-[10px] text-spruce/70">Actuel</div><div className="font-display text-xl font-bold">140 lb</div></div>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#3e8e41" strokeWidth="2" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          <div className="text-right"><div className="text-[10px] text-spruce/70">Visé</div><div className="font-display text-xl font-bold text-leaf">125 lb</div></div>
        </div>
        <svg viewBox="0 0 220 110" className="mt-2 w-full" aria-hidden>
          <defs><linearGradient id="fx-goal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3e8e41" stopOpacity=".25" /><stop offset="1" stopColor="#3e8e41" stopOpacity="0" /></linearGradient></defs>
          {[20, 55, 90].map((y) => <line key={y} x1="0" x2="220" y1={y} y2={y} stroke="#12372a" strokeOpacity=".07" />)}
          <path d="M6 16 C60 40 120 72 214 92 L214 108 L6 108Z" fill="url(#fx-goal)" className="fx-fade" style={{ animationDelay: "1.1s" }} />
          <path d="M6 16 C60 40 120 72 214 92" fill="none" stroke="#3e8e41" strokeWidth="3.5" strokeLinecap="round" pathLength={1} className="fx-draw" />
          <circle cx="6" cy="16" r="4.5" fill="#fff" stroke="#3e8e41" strokeWidth="2.5" />
          <circle cx="214" cy="92" r="5" fill="#3e8e41" className="fx-fade" style={{ animationDelay: "1.3s" }} />
        </svg>
      </Card>
      <div className="fx-rise rounded-2xl bg-sprout/70 p-3 text-[11px]" style={{ animationDelay: "1.4s" }}>
        <b>−1,3 lb par semaine.</b> Un rythme réaliste et durable.
      </div>
      <Card className="fx-rise !py-2.5" style={{ animationDelay: "1.6s" }}>
        <div className="flex justify-between"><span className="text-spruce/70">Prochaine pesée</span><b>Lundi</b></div>
      </Card>
    </BrandPhone>
  );
}

/* 7. Offline mode (upcoming) */
export function OfflineMock() {
  return (
    <BrandPhone title="Mon plan" subtitle="Mercredi" tab="plan">
      <div className="fx-drop flex items-center gap-2 rounded-2xl bg-spruce px-3 py-2 text-[11px] text-white">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9fdc76" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 9.5a12 12 0 0 1 16 0M7 13a7.5 7.5 0 0 1 10 0M10.2 16.4a3 3 0 0 1 3.6 0M3 3l18 18" /></svg>
        Hors ligne : ton plan reste disponible
      </div>
      {[["Déjeuner", "Gruau, petits fruits, yogourt grec"], ["Dîner", "Poulet, riz brun et brocoli"], ["Collation", "Pomme et beurre d'arachide"], ["Souper", "Saumon, quinoa et salade"]].map(([m, d], i) => (
        <Card key={m} className="fx-rise !py-2.5" style={{ animationDelay: `${0.4 + i * 0.15}s` }}>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-leaf-dark">{m}</div>
          <div className="font-medium">{d}</div>
        </Card>
      ))}
      <div className="fx-fade mt-auto flex items-center justify-center gap-2 text-[10px] text-spruce/70" style={{ animationDelay: "1.3s" }}>
        <span className="fx-spin inline-block h-3 w-3 rounded-full border-2 border-leaf border-t-transparent" />
        Synchronisation au retour du réseau · Bientôt
      </div>
    </BrandPhone>
  );
}

/* 8. Protected data (Law 25) */
export function PrivacyMock() {
  return (
    <BrandPhone title="Confidentialité" subtitle="Tes données, sous ton contrôle" tab="profile">
      <div className="fx-pop mx-auto my-1 grid h-16 w-16 place-items-center rounded-3xl bg-[linear-gradient(135deg,#e3f2df,#9fdc76)] text-spruce shadow-[0_10px_20px_-10px_rgba(62,142,65,.8)]">
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3 5 6v5c0 4.6 3 8.4 7 10 4-1.6 7-5.4 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>
      </div>
      {[["Données chiffrées", true], ["Jamais vendues", true], ["Partage avec ton professionnel", false]].map(([l, on], i) => (
        <Card key={String(l)} className="fx-rise flex items-center justify-between !py-2.5" style={{ animationDelay: `${0.3 + i * 0.15}s` }}>
          <span className="font-medium">{l}</span>
          <span className={`flex h-5 w-9 items-center rounded-full p-0.5 ${on ? "justify-end bg-leaf" : "bg-spruce/15"}`}><span className="h-4 w-4 rounded-full bg-white shadow" /></span>
        </Card>
      ))}
      <Card className="fx-rise !py-2.5" style={{ animationDelay: ".8s" }}>
        <div className="flex items-center justify-between font-medium"><span>Consulter mes données</span><span aria-hidden>›</span></div>
      </Card>
      <Card className="fx-rise !py-2.5" style={{ animationDelay: ".95s" }}>
        <div className="flex items-center justify-between font-medium text-[#b23a2b]"><span>Supprimer mon compte</span><span aria-hidden>›</span></div>
      </Card>
      <div className="mt-auto text-center text-[10px] text-spruce/70">Conforme à la Loi 25 du Québec</div>
    </BrandPhone>
  );
}

/* 9. Updates */
export function UpdatesMock() {
  return (
    <BrandPhone title="Nouveautés" subtitle="L'app évolue avec toi" tab="profile">
      {[
        { tag: "Nouveau", title: "Dépense selon ton activité", text: "Course, vélo, marche, musculation : calculée selon ton poids.", c: "bg-sprout text-[#235c26]" },
        { tag: "Amélioré", title: "Calcul de tes besoins", text: "Calories, protéines, glucides, lipides, eau et fibres.", c: "bg-[#fcefd6] text-[#7a4c0c]" },
        { tag: "Bientôt", title: "Scan des aliments", text: "Ajoute un produit avec son code-barres.", c: "bg-[#efe6f2] text-[#5a3b65]" },
      ].map((u, i) => (
        <Card key={u.title} className="fx-rise" style={{ animationDelay: `${0.25 + i * 0.25}s` }}>
          <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${u.c}`}>{u.tag}</span>
          <div className="mt-1.5 font-semibold">{u.title}</div>
          <div className="text-[11px] text-spruce/70">{u.text}</div>
        </Card>
      ))}
      <div className="fx-fade mt-auto flex items-center justify-center gap-2 rounded-2xl bg-spruce py-2 text-[11px] font-semibold text-white" style={{ animationDelay: "1.1s" }}>
        <span className="fx-spin inline-block h-3 w-3 rounded-full border-2 border-[#9fdc76] border-t-transparent" /> À jour automatiquement
      </div>
    </BrandPhone>
  );
}
