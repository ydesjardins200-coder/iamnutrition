# Notes — rencontre avec Dom, mardi 1er décembre 2026 (14 h, chez Dom)

> Copie du document du projet Claude de Yan, ajoutée au dépôt le 28 décembre 2026 pour que tous les assistants
> puissent la lire. Ce sont les notes telles que prises à la rencontre : plusieurs points ont été décidés ou
> bâtis depuis. L'état à jour est dans `docs/BACKLOG.md` et `docs/BUSINESS_RULES.md`.

## Note 1 — Section légale (app + site web) : à planifier ensemble
Une section légale complète est essentielle, autant dans l'app que sur le site web.

État actuel :
- Brouillons déjà en ligne sur le site : `/confidentialite` (politique de confidentialité, Loi 25) et `/conditions` (conditions d'utilisation), avec un avis « brouillon » et des champs à remplir (nom légal de l'entreprise, responsable de la protection des renseignements personnels, adresse, courriel).
- Lien « Confidentialité » dans Compte de l'app.

À décider avec Dom :
- Nom légal de l'entreprise, adresse, courriel; qui est le responsable de la protection des renseignements personnels.
- Avis « pas un avis médical / ne remplace pas un professionnel de la santé » : où l'afficher (inscription, calcul des cibles, coach IA, pied de page).
- Actes réservés au Québec (diététistes-nutritionnistes) : formulation du rôle de l'app et de Dom.
- Conditions de vente : abonnements, renouvellement, annulation, remboursement, taxes (TPS/TVQ).
- Consentements : données de santé, coach IA et photo du repas (envoi à Anthropic, États-Unis), mode hors ligne, courriels et notifications.
- Politique sur les cookies / témoins, et EFVP (évaluation des facteurs relatifs à la vie privée).
- Mentions légales et règles de la communauté (modération, signalement).
- Âge minimum.
- Révision par un avocat avant le lancement.
- Où placer la section dans l'app (Compte › Légal) et dans le pied de page du site.

## Note 2 — Positionnement mieux-être : nutrition + exercice + produits
On vise le mieux-être au sens large. Le membre doit accéder facilement à 3 volets : nutrition, exercice, produits.

Constat :
- Site : le hero est un carrousel qui montre les volets un par un, sans donner la grande image.
- App : rien du côté exercice ni produits (les suppléments sont seulement sur le site).
- L'angle de commercialisation est à revoir pour créer quelque chose de plus solide.

**Décision (Yan, 2026-12-01) : direction validée.** Yan raffine le visuel lui-même.

Proposition retenue (maquette « I AM NUTRITION — Accueil mieux-être », https://claude.ai/artifact/X1DQLQ1tNAVHp99c8JE5Pj) :
- Proposition de valeur : « Mange. Bouge. Complète. Un seul plan. » Le seul plan d'ici où l'assiette, l'entraînement et les suppléments se parlent : la séance change les cibles du jour, les repas s'ajustent, le bon produit arrive au bon moment.
- Site : hero fixe qui montre les 3 volets d'un coup autour d'une carte « Ta journée »; section « Trois volets. Un seul plan. »; une journée type (7 h, 15 h, 17 h, 18 h); méthode de Dominic; tarifs; pied de page avec la section légale.
- App : barre du bas Aujourd'hui · Nutrition · + · Exercice · Produits. Aujourd'hui montre les 3 volets (barres de progression, prochain repas, séance du jour, routine produits). Nouveaux écrans Exercice (programme, séance, activité libre) et Produits (routine cochée qui va au journal, suggestions selon l'objectif, boutique).

À décider avec Dom :
- Valide-t-il la phrase de valeur et les 3 volets?
- Contenu exercice : qui fait les programmes (Dom?), niveaux, à la maison ou au gym; calories via les valeurs MET (tableau de Pat).
- Produits : règles de suggestion (quand proposer quel produit), prix, rabais membres, ce qui est gratuit ou Premium.
- Avertissements santé pour les suppléments (grossesse, médicaments).

## Note 3 — Fonctions gratuites et payantes
Yan et Dom définissent la liste exacte par niveau; Yan revient avec la liste.
- Existant : 2 niveaux (Gratuit, Premium). 5 fonctions réglables dans Admin › Forfaits (photo du repas, repas en une phrase, Que cuisiner ?, plan type, mes plans), toutes Premium par défaut. Le reste est ouvert à tous.
- À fournir : niveau de chaque fonction, limites par jour, et la répartition pour les nouveaux volets Exercice et Produits.

## Note 4 — Structure serveur : un backend client et un backend PRO
> **Remplacée le 29 décembre 2026 (Yan)** : on garde un seul backend et une seule base. Le reste de la note est gardé pour mémoire.

Décision de Yan et Dom : 2 backends sur Railway (iamnutrition CLIENT, déjà en ligne; iamnutrition PRO, nouveau) et 2 bases Postgres (Postgres et Postgres-s2FB). Il faut pouvoir associer un membre client à un membre pro et l'inverse. Configuration à faire ensemble.

Existant : une seule API et une seule base. Le lien pro-client existe déjà (ProClientLinks, ProInvitations, ProNotes, ClientSupplements, questionnaires, plans faits par le pro).

Point d'attention : deux bases Postgres ne se lisent pas entre elles par défaut. Options :
- A. Les 2 API se parlent (recommandé) : la base client garde les données de santé; la base PRO garde les pros, leurs notes et le lien vers l'id du client. L'API PRO demande les données d'un client à l'API client, qui vérifie le lien et le consentement. Une seule source pour les données de santé (Loi 25).
- B. postgres_fdw : la base PRO lit des tables de la base client. Plus rapide à brancher, mais couple fortement les schémas et complique la sécurité.
- C. Deux API, une seule base (schémas séparés) : le plus simple si le but est surtout de séparer le code et les déploiements.

À décider ensemble : la raison principale de la séparation; un compte unique ou des comptes séparés (un pro qui est aussi client); qui est maître du lien pro-client; migration des données pro existantes.

## Note 5 — Code promo du pro et ristourne (modèle influenceur)
Un pro (version PRO) peut donner un code promo à un nouveau membre de la version client pour l'amener sur l'app. Chaque abonnement fait avec ce code donne une ristourne au pro (montant à déterminer). C'est le modèle du marketing d'influence.

Idée de fonctionnement :
- Chaque pro a son code (ex. DOM15), visible et partageable depuis son portail PRO (lien d'inscription + code).
- Le nouveau membre entre le code à l'inscription ou au paiement : il obtient un rabais (à déterminer) et il est associé à ce pro (lien pro-client créé, avec son consentement pour le partage des données).
- Le pro voit dans son portail : inscriptions avec son code, abonnés actifs, ristourne gagnée et versée.
- Stripe : codes promotionnels pour le rabais; la ristourne est calculée sur les paiements réellement encaissés (pas les essais ni les remboursements).
- Lien avec la note 4 : le code relie le membre client au pro, donc il touche les deux backends.

À déterminer :
- Rabais pour le membre : pourcentage ou montant, durée (premier mois, 3 mois, toute la durée).
- Ristourne pour le pro : pourcentage ou montant fixe, une fois ou chaque mois tant que le membre reste abonné, durée maximale; s'applique aussi aux achats de produits?
- Paiement de la ristourne : crédit sur l'abonnement PRO, virement manuel mensuel, ou Stripe Connect (versements automatiques); seuil minimum.
- Code créé par le pro lui-même ou attribué par l'admin; un code peut-il être désactivé.
- Un membre déjà inscrit peut-il utiliser un code après coup?
- Légal à valider : contrat d'affiliation avec le pro, divulgation du lien commercial (le pro doit dire qu'il touche une ristourne), règles des ordres professionnels sur les commissions (ex. diététistes-nutritionnistes), déclaration fiscale des ristournes.

## Note 6 — Deux espaces publicitaires dans l'app client
Yan veut réserver 2 espaces dans l'app client pour diffuser des pubs et des conseils nutrition, selon ses propres sélections.
- Pub interne gratuite : conseil nutrition, produit I AM NUTRITION, nouvelle fonction.
- Pub d'annonceur payante : diffusée seulement après approbation par l'équipe interne.

Proposition d'emplacements :
- Espace 1 : Aujourd'hui, une carte entre les cartes du jour (pas en haut de l'écran).
- Espace 2 : Journal, sous la liste des repas (ou dans le récap de la semaine).
- Format : une carte native (image, titre, texte court, bouton), marquée « Conseil » pour l'interne et « Commandité » pour un annonceur.

Admin (Admin › Publicités) :
- Créer une pub (interne ou annonceur), image, texte, lien, dates de début et de fin, espace(s), priorité.
- Statuts : brouillon → en attente d'approbation → approuvée → en diffusion → terminée; refus avec motif.
- Rotation quand plusieurs pubs visent le même espace; statistiques d'affichages et de clics (sans données personnelles).
- Annonceurs : fiche, facturation via Stripe (montant fixe par période au départ).

À décider :
- Premium sans pub d'annonceur? (conseils internes gardés pour tous?)
- Prix pour un annonceur : par semaine ou par mois, par espace, ou au nombre d'affichages.
- Ciblage : aucun au départ, ou selon l'objectif du membre (perte, prise de masse) avec son consentement. Pas de ciblage sur les données de santé sans consentement (Loi 25).
- Catégories refusées (ex. produits qui font des allégations santé non autorisées par Santé Canada, alcool, régimes extrêmes); règles de publicité à inclure dans les conditions d'utilisation (note 1).
- Les pros (note 5) peuvent-ils acheter un espace?

## Note 7 — Programme de départ gratuit (pour amener vers Premium)
Donner un programme de départ gratuit pour inciter les membres à suivre nos routines alimentaires ou d'exercice sans payer, puis les amener à devenir Premium.

Existant : « Suivre un plan type » est réglé en bloc dans Admin › Forfaits (Premium par défaut). Il faudrait pouvoir marquer un plan type ou un programme précis comme « gratuit » (case dans l'admin), le reste restant Premium.

Proposition :
- Un programme de départ nutrition (ex. plan type de 2 semaines selon l'objectif, avec épicerie) et un programme de départ exercice (ex. 2 semaines, débutant, à la maison).
- Proposé dès la fin de l'inscription : « Commence ton programme de départ gratuit ».
- Suivi visible (jour 5 sur 14, série, progrès) pour créer l'habitude.
- Vers la fin (ex. jours 10 à 14) : invitation à passer Premium pour la suite (semaines suivantes, autres programmes, plans personnalisés), avec possiblement un rabais de fin de programme.
- À la fin, le membre gratuit garde son journal et ses cibles; seule la suite du programme est Premium.

À décider avec Dom :
- Durée du programme de départ (7, 14 ou 21 jours).
- Lesquels : un par objectif (perte, maintien, prise de masse) ou un seul pour tous; nutrition et exercice séparés ou combinés.
- Qui bâtit le contenu (Dom).
- Offre de fin de programme (rabais, essai Premium gratuit), à coordonner avec le code promo des pros (note 5).
- Accessible une seule fois par membre, ou recommençable.

## Note 8 — Les entraîneurs publient des exercices et des plans d'exercice (à planifier)
Autant qu'un chef peut publier une recette, un entraîneur doit pouvoir publier un exercice ou un plan d'exercice.

Existant : les recettes sont publiées par l'équipe dans Admin › Recettes (rôle « content », ex. Dominic). Pas de rôle chef ou entraîneur distinct; rien pour l'exercice.

À construire :
- Bibliothèque d'exercices : nom, groupe musculaire, matériel (aucun, haltères, gym), niveau, consignes, photo ou courte vidéo, valeur MET (calories, tableau de Pat).
- Plans d'exercice : semaines → séances → exercices (séries, répétitions ou durée, repos); niveau, objectif, durée, à la maison ou au gym.
- Publication par un entraîneur : brouillon → révision par l'équipe → publié (même logique d'approbation que les pubs, note 6). Nom de l'entraîneur affiché sur son contenu.
- Côté membre : volet Exercice (maquette, note 2) — parcourir, suivre un plan, cocher ses séries; la séance ajoute ses calories aux cibles.
- Gratuit ou Premium réglable par plan (lié aux notes 3 et 7 : un plan de départ gratuit).

À décider :
- Qui sont les entraîneurs : membres PRO (note 4) avec un type « entraîneur », ou un rôle de contenu à part? Même question pour les chefs (aujourd'hui l'équipe).
- Les entraîneurs sont-ils rémunérés (part des abonnements, ristourne comme la note 5) ou bénévoles / partenaires?
- Vidéos : hébergement (coût, poids) ou photos seulement au départ.
- Droits sur le contenu publié (licence à I AM NUTRITION, retrait possible), à inclure dans les conditions (note 1).
- Responsabilité : avertissement « consulte un médecin avant de commencer », niveaux clairs, pas de conseils pour blessures.

## Note 9 — Onboarding : le portrait complet de l'activité du membre
Dans l'onboarding, on doit connaître les habitudes d'exercice du membre : sa routine journalière, hebdomadaire et mensuelle. But : avoir le portrait complet de son activité et ne pas lui faire répéter les mêmes saisies dans l'app.

Existant :
- Étape « Ton activité et ton objectif » : niveau d'activité au quotidien (sans les entraînements).
- Étape « Tes entraînements » : liste d'activités avec minutes par jour en moyenne (facultative). C'est ce que le moteur de Dom utilise (parité Excel).

Proposition de questions :
- Journalier : type de travail (assis, debout, physique), déplacements actifs (marche, vélo), pas par jour si connu.
- Hebdomadaire : chaque activité régulière avec jours de la semaine, durée et intensité (ex. musculation lun-mer-ven 60 min, course sam 45 min).
- Mensuel ou occasionnel : sorties moins fréquentes (randonnée, ski, hockey du dimanche, tournoi), environ combien de fois par mois.
- Contexte : lieu (maison, gym, extérieur), matériel disponible, niveau d'expérience, disponibilités, blessures ou limites (avec consentement, donnée de santé).

Comment on s'en sert pour ne pas faire répéter :
- La routine devient un horaire : les séances prévues apparaissent d'elles-mêmes dans Aujourd'hui; le membre confirme d'un toucher (« Fait », « Pas aujourd'hui », « Modifier ») au lieu de tout ressaisir.
- Les cibles du jour s'ajustent selon le jour (plus les jours d'entraînement), en lien avec la note 2.
- Les programmes proposés (notes 7 et 8) tiennent compte du lieu, du matériel, du niveau et des disponibilités.
- Révision rapide de la routine tous les mois environ (« Ta routine a-t-elle changé? »), plutôt que de tout redemander.
- Les montres et applis (Garmin, Fitbit, Strava, Oura) pourront remplir les séances automatiquement plus tard.

Point technique : le moteur de Dom prend des minutes par jour en moyenne. La routine détaillée doit continuer à produire cette moyenne pour garder la parité avec l'Excel, sauf si Dom décide de passer à des cibles différentes selon le jour (changement de règle à valider).

À décider avec Dom :
- Cibles fixes (moyenne de la semaine, comme l'Excel) ou différentes selon les jours d'entraînement?
- Questions obligatoires ou facultatives; longueur acceptable de l'onboarding (garder l'inscription courte, compléter le portrait plus tard?).
- Demander les blessures et limites dès l'onboarding ou seulement en ouvrant le volet Exercice.

## Note 10 — Bilan de santé du client (questions oui ou non)
Un bilan de santé simple, en oui ou non, pour adapter les recommandations (ex. diabétique ou non) et les exercices (ex. problème cardiaque). Ça protège côté légal et ça fait professionnel.

Existant : le portail PRO a déjà des questionnaires (évaluation, suivi) remplis par le pro pour un client. Rien de rempli par le membre lui-même dans l'app client.

Proposition :
- Volet exercice : s'appuyer sur le Q-AAP+ (PAR-Q+), le questionnaire reconnu au Canada (Société canadienne de physiologie de l'exercice) pour savoir si une personne peut commencer à bouger sans avis médical. Ex. : problème cardiaque ou haute pression diagnostiqué par un médecin? Douleur à la poitrine au repos ou à l'effort? Étourdissements ou perte de conscience? Autre maladie chronique? Médicaments pour une maladie chronique? Problème aux os, articulations ou muscles aggravé par l'activité? Un médecin a-t-il dit de faire de l'activité seulement sous supervision? (Utiliser la version officielle, vérifier les conditions d'utilisation.)
- Volet nutrition (à valider avec Dom) : diabète (type 1 ou 2), maladie rénale, maladie du foie ou de la thyroïde, haute pression, grossesse ou allaitement, allergies ou intolérances alimentaires (lesquelles), médicaments qui interagissent avec l'alimentation (ex. anticoagulants), chirurgie bariatrique, moins de 18 ans.
- Moment : dans l'onboarding, juste avant le calcul des cibles (court, oui ou non); refait chaque année ou quand un élément change (« Ta santé a-t-elle changé? »).

Ce qu'un « oui » déclenche (règle importante) :
- On ne fait PAS de plan adapté à la maladie : au Québec, le plan de traitement nutritionnel d'une maladie est réservé aux diététistes-nutritionnistes, et l'évaluation médicale aux médecins.
- Un « oui » déclenche plutôt : un message clair (« Parle à ton médecin avant de commencer »), des limites (pas de déficit calorique agressif, pas de jeûne, exercices d'intensité légère seulement, pas de suggestions de suppléments à risque), et une proposition d'être suivi par un pro de la plateforme (lien avec les notes 4 et 5).
- Pour l'exercice : un oui au Q-AAP+ = attestation médicale demandée avant les programmes plus intenses.
- Le coach IA lit ces réponses et applique les mêmes signaux d'alerte (proposition coach IA).

Légal et Loi 25 :
- Ce sont des données de santé sensibles : consentement explicite, finalité expliquée, minimum nécessaire, chiffrées, jamais dans les logs, accès par un pro seulement avec le consentement du membre, mise à jour de l'EFVP et de la politique de confidentialité.
- Garder une trace datée des réponses et de l'acceptation de l'avertissement (preuve en cas de litige).
- Le bilan protège, mais ne remplace pas un avertissement clair ni une révision par l'avocat (note 1).

À décider avec Dom :
- La liste exacte des questions nutrition, et ce que chaque « oui » change dans l'app.
- Obligatoire ou facultatif (si le membre refuse de répondre : mode prudent par défaut?).
- Qui valide les règles : Dom, un diététiste-nutritionniste, un kinésiologue.

## Note 11 — Maquette de l'app future, boutique en 1 clic et produits selon les carences
Maquette « I AM NUTRITION — App future » (https://claude.ai/artifact/Eszbm4x3D543dkD7GH3nNr) : 10 écrans, sans le frigo. Inscription en 4 écrans (bienvenue + code du pro, bilan de santé, routine d'activité, programme de départ), puis Aujourd'hui, Nutrition, Exercice, Produits, Moi, et passage à Premium.

**Décision (Yan et Dom, 2026-12-01) : concept aimé dans l'ensemble; à raffiner ensemble.** Mon frigo est retiré de l'app.

Produits — ce que Yan et Dom veulent :
- Une boutique complète en ligne dans l'app (catégories, fiches produit, commandes).
- Achat en 1 clic : l'adresse de livraison et la carte sont déjà enregistrées; une fenêtre de confirmation avant de payer (produit, livraison, carte, rabais membre, total avec taxes).
- Suggestions selon les carences : à partir du journal des 7 derniers jours (13 vitamines et minéraux déjà suivis vs Santé Canada, PR #68), proposer le bon produit pour équilibrer la routine.

Dans la maquette (onglets « Pour toi » et « Boutique ») :
- Pour toi : routine du jour, puis « Pour équilibrer ta semaine » : chaque carence avec son % de la cible, d'abord 3 aliments (comme le récap de la semaine), ensuite le produit qui aide, bouton Acheter.
- Boutique : catégories (Protéines, Entraînement, Santé), grille des 9 produits du catalogue, « Acheter en 1 clic ».
- Confirmation en fenêtre du bas, puis « Commande confirmée » et « Ajouter à ma routine ».

Points techniques et légaux :
- Stripe garde la carte (jamais chez nous); achat en 1 clic = paiement avec la carte enregistrée, après confirmation du membre. Adresse de livraison enregistrée dans le compte. TPS/TVQ via Stripe Tax.
- Il faut : gestion des stocks ou lien avec le fournisseur, frais et délais de livraison, retours et remboursements (conditions de vente, note 1), suivi de commande, courriel de reçu.
- Suggestions de produits selon les carences : « l'assiette d'abord », règles écrites et validées par Dom (quelle carence → quel produit), jamais présenté comme un diagnostic; les produits contre-indiqués selon le bilan de santé (note 10) ne sont pas suggérés. Allégations santé limitées à ce que permet l'homologation Santé Canada (NPN) de chaque produit.

À décider avec Dom :
- Table carence → produit (et composition de chaque produit : ex. Synermag = magnésium? à confirmer avec la fiche).
- Seuil pour suggérer (ex. moins de 70 % de la cible sur 7 jours).
- Prix, rabais membre Premium, frais de livraison, livraison gratuite à partir de X $.
- Abonnement aux produits (livraison automatique chaque mois)?
- Qui expédie (I AM NUTRITION, XPN, un entrepôt)?
