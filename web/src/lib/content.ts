// Site content shared between pages (home, pricing, features).

export const FREE_FEATURES = [
  "Calcul de tes besoins et de tes macros",
  "Journal alimentaire et scan de codes-barres",
  "Tes aliments et tes recettes",
  "Activités et calories dépensées",
  "Créer tes propres plans d’entraînement",
  "Suivi du poids, de l’eau et des habitudes",
  "Bilan de la semaine",
];

export const PREMIUM_LIST: { label: string; soon?: boolean }[] = [
  { label: "Création de ton menu de la semaine" },
  { label: "Liste d’épicerie tirée de ton menu" },
  { label: "Plans types ajustés à tes cibles" },
  { label: "Vitamines et minéraux dans ton bilan" },
  { label: "Séance guidée avec minuterie et records" },
  { label: "Progression pour chaque exercice" },
];
export const PREMIUM_FEATURES = PREMIUM_LIST.map((p) => p.label);

export const FAQ: { q: string; a: string }[] = [
  {
    q: "Est-ce que c'est gratuit?",
    a: "Oui. Tu peux noter tes repas, créer tes plans d’entraînement et suivre tes progrès gratuitement. Avec Premium, tu peux aussi composer tes menus ou partir d’un plan type ajusté à tes cibles. Ta liste d’épicerie se fait à partir de ton menu.",
  },
  {
    q: "Sur quoi reposent les calculs?",
    a: "Ton métabolisme de base est calculé avec l'équation de Mifflin-St Jeor, multiplié par ton niveau d'activité, puis on ajoute la dépense de tes exercices. Les fourchettes de protéines, glucides et lipides suivent les recommandations reconnues, et les valeurs nutritives des aliments viennent de Santé Canada.",
  },
  {
    q: "Dois-je installer une application?",
    a: "Non. I AM NUTRITION fonctionne dans ton navigateur, sur téléphone comme sur ordinateur. Sur ton téléphone, tu peux l'ajouter à ton écran d'accueil pour l'ouvrir comme une app.",
  },
  {
    q: "Est-ce que ça se connecte à ma montre?",
    a: "Pas pour l'instant. On étudie les connexions possibles, en commençant par Strava. En attendant, tu ajoutes tes activités à la main. Apple Santé n'est pas accessible à partir d'une application web, donc il ne sera pas offert pour l'instant.",
  },
  {
    q: "Qu'arrive-t-il à mes données?",
    a: "Tes données sont chiffrées, ne sont jamais vendues et servent seulement à calculer tes recommandations. Tu peux les consulter, les corriger ou supprimer ton compte en tout temps. Les détails sont dans notre politique de confidentialité.",
  },
  {
    q: "Puis-je annuler mon abonnement?",
    a: "Oui, en tout temps, à partir de la page Abonnement. Tu gardes l'accès Premium jusqu'à la fin de la période payée.",
  },
  {
    q: "Est-ce que ça remplace un professionnel de la santé?",
    a: "Non. L'application donne des recommandations générales. Si tu as une condition médicale, si tu es enceinte ou si tu prends des médicaments, parle à un professionnel de la santé avant de changer ton alimentation.",
  },
];

// Product names from Dominic's spreadsheet. No health claims on the site.
export const SUPPLEMENTS = [
  "Protéine", "GREENS", "Électrolytes", "Pré-entraînement", "Créatine", "Esto Control", "Probio 7", "Cool Down", "Synermag",
];
