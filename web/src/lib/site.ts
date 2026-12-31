// Site-wide information. Values in [BRACKETS] must be filled in before launch.
export const SITE = {
  name: "I AM NUTRITION",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://iamnutrition.netlify.app").replace(/\/$/, ""),
  description:
    "Calcule tes calories et tes macros selon ton corps et ton activité, puis suis un plan de repas bâti avec des aliments d'ici. Pour toi, ou pour tes clients.",
  legalName: "[NOM LÉGAL DE L'ENTREPRISE]",
  email: "[COURRIEL DE CONTACT]",
  privacyOfficer: "[NOM DU RESPONSABLE DE LA PROTECTION DES RENSEIGNEMENTS PERSONNELS]",
  address: "[ADRESSE POSTALE]",
  phone: "[TÉLÉPHONE]",
  /** Shown in the terms, one sentence each. */
  refundPolicy: "[POLITIQUE DE REMBOURSEMENT À DÉFINIR]",
  deliveryPolicy: "[DÉLAI DE LIVRAISON, TRANSPORTEUR ET RETOURS À DÉFINIR]",
  lastLegalUpdate: "30 décembre 2026",
};

export const isPlaceholder = (v: string) => v.startsWith("[");
