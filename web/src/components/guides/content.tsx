import Link from "next/link";
import type { Guide } from "@/lib/guides";
import { EXAMPLES, PROTEIN_FOODS, RDA_PROTEIN_G_PER_KG, RULES, caloriesByAge, caloriesByLevel, kcal10, macrosForFour, proteinByWeight, targets, whole } from "@/lib/guides/numbers";
import { Answer, Out, P, Section, Steps, Table } from "./parts";

const HC = "https://www.canada.ca/fr/sante-canada/services/aliments-nutrition/saine-alimentation/apports-nutritionnels-reference/tableaux/";
const HC_ENERGY = `${HC}equations-servant-estimer-besoin-energetique.html`;
const HC_MACROS = `${HC}valeurs-reference-relatives-macronutriments.html`;
const a = "font-semibold text-leaf-dark underline underline-offset-4";
const range = (r: { min: number; max: number }) => `${whole(r.min)} à ${whole(r.max)} g`;

const NOT_FOR = {
  q: "À qui ce calcul ne s'adresse pas?",
  a: "Aux moins de 18 ans, aux personnes enceintes ou qui allaitent, et à celles qui ont une condition médicale qui touche leur alimentation. Dans ces cas, parle à une nutritionniste ou à ton médecin.",
};

const f = targets(EXAMPLES.F), m = targets(EXAMPLES.M);
const fLose = targets(EXAMPLES.F, "LightlyActive", "Lose"), fGain = targets(EXAMPLES.F, "LightlyActive", "Gain");

function Calories() {
  return (
    <>
      <Answer>
        <p>Ça dépend de ton âge, de ta taille, de ton poids et de ce que tu bouges. Pour garder son poids, {EXAMPLES.F.who} et peu active a besoin d&apos;environ <strong>{kcal10(f.targetKcal)} kcal</strong> par jour. Pour {EXAMPLES.M.who} et peu actif, c&apos;est environ <strong>{kcal10(m.targetKcal)} kcal</strong>.</p>
        <p>C&apos;est un point de départ, pas une règle : ton chiffre à toi se calcule en deux minutes.</p>
      </Answer>
      <Section id="activite" title="Selon ce que tu bouges">
        <P>Même personne, même poids : ce qui change le plus le chiffre, c&apos;est l&apos;activité de tous les jours.</P>
        <Table caption="Calories par jour pour garder son poids, selon le niveau d'activité" head={["Activité au quotidien", "Femme (kcal)", "Homme (kcal)"]}
          rows={caloriesByLevel().map((l) => ({ label: <>{l.label}<span className="block text-[0.85rem] font-normal text-[#44604f]">{l.text}</span></>, cells: [kcal10(l.F), kcal10(l.M)] }))}
          note={<>Pour {EXAMPLES.F.who}, et {EXAMPLES.M.who}. Sans compter les entraînements, qui s&apos;ajoutent à part.</>} />
      </Section>
      <Section id="age" title="Selon ton âge">
        <P>À poids et à taille égaux, l&apos;estimation baisse un peu avec les années : le corps dépense moins au repos.</P>
        <Table caption="Calories par jour pour garder son poids, selon l'âge" head={["Âge", "Femme (kcal)", "Homme (kcal)"]}
          rows={caloriesByAge().map((r) => ({ label: `${r.age} ans`, cells: [kcal10(r.F), kcal10(r.M)] }))}
          note="Les deux mêmes personnes, peu actives; seul l'âge change." />
      </Section>
      <Section id="calcul" title="Comment on arrive à ce chiffre">
        <Steps items={[
          { title: "Ton métabolisme de base.", text: <>Ce que ton corps dépense au repos, calculé avec l&apos;équation de Mifflin-St Jeor à partir de ton âge, de ton sexe, de ta taille et de ton poids. Pour la femme de l&apos;exemple : {kcal10(f.bmrKcal)} kcal.</> },
          { title: "Ton activité.", text: <>On multiplie par un facteur qui va de {RULES.activityMin} (sédentaire) à {RULES.activityMax} (travail très physique).</> },
          { title: "Tes entraînements.", text: <>On ajoute ce que tu dépenses à l&apos;exercice, selon l&apos;activité et sa durée.</> },
          { title: "Ton objectif.", text: <>Pour garder ton poids, on s&apos;arrête là. Sinon, on ajuste, comme ci-dessous.</> },
        ]} />
      </Section>
      <Section id="objectif" title="Pour perdre du poids ou prendre de la masse">
        <P>La méthode I AM NUTRITION ajuste le chiffre sans le bousculer : environ {RULES.lose} % de moins pour perdre du poids (de {RULES.loseMin} à {RULES.loseMax} % selon le rythme choisi), environ {RULES.gain} % de plus pour prendre de la masse (de {RULES.gainMin} à {RULES.gainMax} %). Pour la femme de l&apos;exemple, ça donne {kcal10(fLose.targetKcal)} kcal ou {kcal10(fGain.targetKcal)} kcal par jour.</P>
        <P>Une cible plus basse n&apos;est pas une meilleure cible. Sous {RULES.lowF} kcal pour une femme ou {RULES.lowM} kcal pour un homme, notre calculateur te le signale : c&apos;est le moment d&apos;en parler à un professionnel.</P>
      </Section>
      <Section id="sante-canada" title="Et Santé Canada?">
        <P>Santé Canada publie ses propres <Out href={HC_ENERGY}>équations pour estimer le besoin énergétique</Out>. Elles tiennent compte des mêmes informations, mais ne sont pas les mêmes : le résultat peut différer du nôtre. Dans les deux cas, c&apos;est une estimation. Ton poids au fil des semaines reste le meilleur indice que tu manges assez, ou trop.</P>
      </Section>
    </>
  );
}

const weights = proteinByWeight();
const w150 = weights.find((w) => w.lb === 150)!;

function Protein() {
  return (
    <>
      <Answer>
        <p>La méthode I AM NUTRITION vise <strong>{RULES.proteinMin} à {RULES.proteinMax} g de protéines par kilo de poids</strong>, par jour. Pour une personne de 150 lb (68 kg), ça donne <strong>{range(w150)}</strong> par jour.</p>
        <p>L&apos;apport recommandé par Santé Canada pour un adulte est plus bas : <Out href={HC_MACROS}>{RDA_PROTEIN_G_PER_KG.toLocaleString("fr-CA", { minimumFractionDigits: 1 })} g par kilo</Out>, soit {whole(w150.rda)} g pour la même personne.</p>
      </Answer>
      <Section id="poids" title="Selon ton poids">
        <Table caption="Protéines par jour selon le poids" head={["Ton poids", "Apport recommandé (Santé Canada)", "Méthode I AM NUTRITION"]}
          rows={weights.map((w) => ({ label: <>{w.lb} lb<span className="block text-[0.85rem] font-normal text-[#44604f]">{whole(w.kg)} kg</span></>, cells: [`${whole(w.rda)} g`, range(w)] }))}
          note={<>Pour ton poids exact : divise tes livres par 2,2, puis multiplie par {RULES.proteinMin} et par {RULES.proteinMax}.</>} />
      </Section>
      <Section id="assiette" title="Ce que ça donne dans une assiette">
        <P>Pas besoin de peser chaque bouchée. Avec quelques repères, tu vois vite où tu en es.</P>
        <Table caption="Protéines dans des aliments courants" head={["Aliment", "Protéines"]}
          rows={PROTEIN_FOODS.map((x) => ({ label: <>{x.label}<span className="block text-[0.85rem] font-normal text-[#44604f]">{x.portion}</span></>, cells: [`${x.g} g`] }))}
          note="Valeurs arrondies, tirées de la liste d'aliments de l'application, bâtie sur le Fichier canadien sur les éléments nutritifs." />
      </Section>
      <Section id="repartir" title="Une source à chaque repas">
        <P>Le plus simple, c&apos;est de prévoir une source de protéines au déjeuner, au dîner et au souper, plutôt que de tout mettre au souper. Un yogourt grec le matin, des lentilles le midi et du poulet le soir, c&apos;est déjà {PROTEIN_FOODS.filter((x) => /^Yogourt|^Lentilles|^Poitrine/.test(x.label)).reduce((s, x) => s + x.g, 0)} g, sans compter le pain, le lait ou les noix.</P>
      </Section>
    </>
  );
}

function Macros() {
  const t = f;
  return (
    <>
      <Answer>
        <p>Les macros, ce sont les protéines, les glucides et les lipides : ce qui fournit l&apos;énergie de tes repas. Les protéines se calculent selon ton poids; les glucides et les lipides, comme une part de tes calories.</p>
        <p>Pour {EXAMPLES.F.who}, ça donne environ <strong>{range(t.proteinG)} de protéines</strong>, <strong>{range(t.carbG)} de glucides</strong> et <strong>{range(t.fatG)} de lipides</strong> par jour.</p>
      </Answer>
      <Section id="energie" title="Combien d'énergie dans un gramme">
        <Table caption="Énergie fournie par un gramme de chaque macro" head={["Macro", "Par gramme"]}
          rows={[{ label: "Protéines", cells: ["4 kcal"] }, { label: "Glucides", cells: ["4 kcal"] }, { label: "Lipides", cells: ["9 kcal"] }]} />
      </Section>
      <Section id="etapes" title="Le calcul, étape par étape">
        <Steps items={[
          { title: "Tes calories.", text: <>Tout part de là. Pour la femme de l&apos;exemple, peu active et qui garde son poids : {kcal10(t.targetKcal)} kcal. Voir <Link href="/guides/calories-par-jour" className={a}>combien de calories par jour</Link>.</> },
          { title: "Tes protéines.", text: <>De {RULES.proteinMin} à {RULES.proteinMax} g par kilo de poids, donc {range(t.proteinG)}. Voir <Link href="/guides/proteines-par-jour" className={a}>combien de protéines par jour</Link>.</> },
          { title: "Tes glucides.", text: <>De {RULES.carb} de tes calories, divisés par 4 : {range(t.carbG)}.</> },
          { title: "Tes lipides.", text: <>De {RULES.fat} de tes calories, divisés par 9 : {range(t.fatG)}.</> },
        ]} />
        <P>Les fourchettes de glucides et de lipides sont celles que Santé Canada juge <Out href={HC_MACROS}>acceptables pour les adultes</Out>. Ce sont des fourchettes, pas des cibles au gramme près : plus de l&apos;un, un peu moins de l&apos;autre, et le total reste le même.</P>
      </Section>
      <Section id="exemples" title="Quatre exemples">
        <ul className="grid gap-4 sm:grid-cols-2">
          {macrosForFour().map(({ label, t: x }) => (
            <li key={label} className="rounded-[22px] border border-line bg-surface p-5">
              <h3 className="font-semibold">{label}</h3>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">{kcal10(x.targetKcal)} kcal</p>
              <dl className="mt-3 divide-y divide-line text-[0.95rem]">
                {[["Protéines", x.proteinG], ["Glucides", x.carbG], ["Lipides", x.fatG]].map(([k, r]) => (
                  <div key={k as string} className="flex justify-between gap-3 py-2"><dt className="text-[#44604f]">{k as string}</dt><dd className="font-semibold tabular-nums">{range(r as { min: number; max: number })}</dd></div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
        <p className="text-[0.9rem] leading-relaxed text-[#44604f]">Peu actifs, pour garder leur poids. Femmes de 5 pi 5 po, hommes de 5 pi 10 po.</p>
      </Section>
    </>
  );
}

export const CONTENT: Record<Guide["slug"], { Body: () => React.ReactNode; faq: { q: string; a: string }[] }> = {
  "calories-par-jour": {
    Body: Calories,
    faq: [
      { q: "Calories ou kcal, c'est quoi la différence?", a: "Aucune, dans la vie de tous les jours. Le mot exact est « kilocalorie » (kcal), mais tout le monde dit « calorie ». Sur les étiquettes d'ici, « Calories » veut dire kcal." },
      { q: "Pourquoi un autre calculateur me donne un chiffre différent?", a: "Parce qu'il utilise peut-être une autre équation, ou une autre façon de décrire ton activité. Un écart de 100 ou 200 kcal n'a rien d'anormal : ce sont toutes des estimations." },
      NOT_FOR,
    ],
  },
  "proteines-par-jour": {
    Body: Protein,
    faq: [
      { q: "Faut-il prendre de la poudre de protéines?", a: "Non, ce n'est pas obligatoire. Des repas avec une source de protéines suffisent à bien des gens. Une poudre dépanne quand tu manques de temps; elle ne remplace pas une alimentation variée." },
      { q: "Est-ce que les protéines végétales comptent?", a: "Oui. Le tofu, les lentilles, les pois chiches et les haricots comptent dans ta journée comme le reste. Varie tes sources." },
      { q: "À qui ces chiffres ne s'adressent pas?", a: "Aux moins de 18 ans, aux personnes enceintes ou qui allaitent, et à celles qui ont une condition médicale qui touche leur alimentation, comme une maladie des reins. Dans ces cas, parle à une nutritionniste ou à ton médecin avant de changer tes protéines." },
    ],
  },
  "calculer-ses-macros": {
    Body: Macros,
    faq: [
      { q: "Est-ce que je dois atteindre mes macros au gramme près?", a: "Non. Ce sont des fourchettes. Regarde ta semaine plutôt que ta journée : c'est l'ensemble qui compte." },
      { q: "Et les fibres?", a: "Elles font partie des glucides, mais on les suit à part. Le calculateur te donne ta cible de fibres et d'eau avec tes macros." },
      NOT_FOR,
    ],
  },
};
