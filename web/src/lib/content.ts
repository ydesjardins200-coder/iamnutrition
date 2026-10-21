// Site content shared between pages (home, pricing, features).

export const FREE_FEATURES = [
  "Calcul de tes calories, protéines, glucides, lipides, eau et fibres",
  "Journal alimentaire avec recherche et totaux par repas",
  "Suivi du poids et de l'eau",
  "Habitudes quotidiennes",
];

export const PREMIUM_FEATURES = [
  "Plan de repas hebdomadaire personnalisé, avec liste d'épicerie",
  "Analyses avancées de tes progrès",
  "Recettes exclusives",
  "Coaching personnalisé par IA",
  "Défis et contenu exclusif",
  "Support prioritaire",
];

export const FAQ: { q: string; a: string }[] = [
  {
    q: "Est-ce que c'est gratuit?",
    a: "Le calcul de tes besoins, le journal alimentaire et le suivi de ton poids sont gratuits. Premium ajoute le plan de repas hebdomadaire, les recettes, les analyses avancées, le coaching et les défis, à partir de 6,66 $ par mois.",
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
    a: "Les connexions à Garmin, Fitbit, Strava et Oura sont prévues. Apple Santé n'est pas accessible à partir d'une application web, donc il ne sera pas offert pour l'instant.",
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
