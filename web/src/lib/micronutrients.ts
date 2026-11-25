/**
 * What each tracked vitamin and mineral does and where to find it. Content from Pat's cheat sheet
 * ("Aide-mémoire vitamines et minéraux", LeNaturoPat.com), shortened; recommended amounts come from the API
 * (Health Canada, by sex and age), not from here.
 */
export const MICRO_INFO: Record<string, { role: string; sources: string }> = {
  ca: { role: "Solidité des os et des dents, battements du cœur, contraction des muscles, coagulation.", sources: "Produits laitiers, fromage, tofu coagulé au calcium, chou frisé, brocoli, haricots rouges." },
  fe: { role: "Fabrication des globules rouges qui transportent l'oxygène, synthèse de l'ADN.", sources: "Viande rouge, volaille, poisson, foie, haricots, tofu, céréales enrichies, légumes-feuilles, huîtres." },
  mg: { role: "Fonctions nerveuses et musculaires, structure des os, production d'énergie.", sources: "Noix, haricots, céréales de son, épinards, grains entiers, banane." },
  k: { role: "Équilibre des liquides, activité cardiaque, contraction musculaire, système nerveux.", sources: "Pommes de terre, bananes, jus d'orange et de tomate, fèves de soya, abricots, prunes." },
  zn: { role: "Immunité, cicatrisation, croissance, goût et odorat.", sources: "Viandes maigres, huîtres, œufs, fruits de mer, produits laitiers, grains entiers." },
  se: { role: "Action antioxydante, hormones thyroïdiennes.", sources: "Noix du Brésil, porc, volaille, œufs, crevettes, flétan, céréales." },
  vitA: { role: "Vision, immunité, croissance et réparation des tissus.", sources: "Foie, œufs, produits laitiers, légumes vert foncé et orangés (carotte, patate douce)." },
  vitC: { role: "Action antioxydante, collagène, cicatrisation, résistance aux infections.", sources: "Agrumes, poivrons, brocoli, tomates, baies, melons." },
  vitD: { role: "Os et dents (absorption du calcium et du phosphore), immunité.", sources: "Saumon, sardines, jaune d'œuf, lait enrichi; le soleil la fait produire par la peau." },
  vitE: { role: "Action antioxydante, soutien du système immunitaire.", sources: "Huiles végétales, germe de blé, noix et graines, légumes vert foncé." },
  b6: { role: "Utilisation des protéines, glucides et gras; globules rouges, neurotransmetteurs.", sources: "Poisson, volaille, viande, pommes de terre, épinards, céréales enrichies." },
  folate: { role: "Croissance des cellules, synthèse de l'ADN, globules rouges.", sources: "Légumes-feuilles, haricots secs, oranges, céréales et pâtes enrichies." },
  b12: { role: "Système nerveux, globules rouges, énergie tirée des protéines et des gras.", sources: "Viande de bœuf, poisson, volaille, œufs, produits laitiers, palourdes." },
};
