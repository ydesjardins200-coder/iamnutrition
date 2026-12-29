# Audit Premium et conversion

De : Claude · Date : 29 décembre 2026 · Demandé par Yan (stratégie Premium V1) · Tâches : B-21 à B-30

**Comment ç'a été vérifié.** Lecture du code de `main`, suite de tests complète (API et navigateur), essais dans le bac à
sable Stripe, liste des variables de Railway (les noms seulement). **Non vu** : la base de production, les réglages faits
dans Admin › Forfaits, les variables de Netlify, le site en ligne. Ce qui en dépend porte le statut 7 ou « à confirmer ».

## 1. L'essentiel

1. **Le cœur de Premium fonctionne** : plans de repas, plans types, épicerie, programmes, vitamines et minéraux. Les droits
   sont vérifiés par le serveur, pas seulement à l'écran.
2. **Le contenu est mince et n'est pas validé.** 5 plans types et 3 programmes, tous des exemples. Les 3 programmes affichent
   au membre « Programme exemple, à valider par Dom avant le lancement ».
3. **Trois fonctions IA sont prêtes mais éteintes** : aucune clé dans Railway. L'app les cache, donc personne ne paie pour elles.
4. **Le site promet trois choses inexactes** (section 5), dont les rappels sur téléphone, éteints en production.
5. **Un risque de double facturation** après un paiement refusé. Corrigé dans la PR #156, en attente de relecture.
6. **On ne pouvait pas mesurer la conversion vers Premium** : la caisse de la boutique et celle de Premium étaient comptées
   ensemble. Corrigé dans B-22, à relire aussi.
7. **Stripe est encore en bac à sable.** Aucun vrai revenu, aucune taxe perçue.

## 2. Matrice Gratuit / Premium

Statuts : **1** disponible · **2** développée, configuration requise · **3** développée, contenu à fournir ou à valider ·
**4** partielle · **5** à développer · **6** à corriger · **7** non vérifiable d'ici.

« Forfait » = le réglage par défaut du code. L'admin peut le changer pour les huit fonctions marquées ⚙ (Admin › Forfaits).

### Nutrition

| Fonction | Forfait | Statut | Détail |
|---|---|---|---|
| Calcul des besoins | Gratuit | 1 | Conforme à l'Excel de Dom (tests de parité). |
| Journal alimentaire, macros | Gratuit | 1 | Fonctionne hors ligne. Copie d'un repas, favoris, aliments récents. |
| Scan du code-barres | Gratuit | 1 | Dépend d'Open Food Facts : certains produits manquent. |
| Aliments et recettes du membre | Gratuit | 1 | |
| Recettes de l'équipe | Gratuit | 3 | 10 recettes au départ. |
| Mes plans de repas ⚙ | Premium | 1 | **Le membre compose** son plan ou part d'un plan type. Rien n'est généré automatiquement. |
| Plans types ⚙ | Premium (l'aperçu est gratuit) | 3 | 5 exemples, portions ajustées aux cibles du membre. À valider par Dom. |
| Liste d'épicerie | Premium | 1 | Tirée du plan. Fait partie de « Mes plans de repas » et « Plans types ». |
| Remplacer un aliment du plan | Premium | 4 | Le membre choisit lui-même. Aucune substitution suggérée. |
| Préférences et exclusions alimentaires | – | 5 | Rien dans le code. |
| Vitamines et minéraux ⚙ | Premium | 1 | Dans le bilan de la semaine. Valeurs inconnues signalées, pas devinées. |
| Photo du repas, photo d'étiquette ⚙ | Premium | 2 | `MealPhoto__Provider` et `MealPhoto__ApiKey`. Limite par jour réglable. Cachée d'ici là. |
| Repas en une phrase ⚙ | Premium | 2 | Même clé, même remarque. |
| Que cuisiner ? ⚙ | Premium | 2 | Même clé. L'écran du frigo a été retiré du menu; sort à décider (backlog, section 3). |

### Entraînement

| Fonction | Forfait | Statut | Détail |
|---|---|---|---|
| Bibliothèque d'exercices | Gratuit | 3 | 47 exercices expliqués. À valider par Dom. |
| Journal d'activités, calories | Gratuit | 1 | Séries, répétitions ou secondes, charge, minutes. |
| **Mes plans d'entraînement** ⚙ | **Gratuit** | 1 | Semaine, séries, répétitions, repos, copie d'une journée. **La stratégie le voudrait Premium : décision de Yan.** |
| Programmes de l'équipe ⚙ | Premium, sauf ceux marqués gratuits | 3 | 3 exemples, dont 1 gratuit (« Départ · 2 semaines »). |
| Séances guidées, minuterie de repos | – | 5 | Le temps de repos se note, rien ne le chronomètre. |
| Comparaison avec la séance précédente, progression des charges | – | 5 | Les charges sont enregistrées : les données existent. |
| Programme créé selon le profil (objectif, équipement, jours) | – | 5 | La page Exercice en montre une démonstration, sans rien enregistrer. |
| Muscles en 3D | – | 5 dans l'app | Sur le site public seulement. |
| Strava, Garmin, Fitbit, Oura | – | 5 | Section 9. |

### Objectifs et résultats

| Fonction | Forfait | Statut | Détail |
|---|---|---|---|
| Poids, eau, habitudes, badges | Gratuit | 1 | Courbe sur 30 jours, 3 mois ou 1 an. |
| Bilan de la semaine | Gratuit (sans les vitamines) | 1 | |
| Rappels sur téléphone | Gratuit | 2 | `Push__PublicKey` et `Push__PrivateKey` absentes de Railway : **rien ne part**. |
| Tendances sur 4, 8 et 12 semaines, analyses avancées | – | 5 | |
| Mensurations, photos de progression, rapport mensuel | – | 5 | Photos : données sensibles, à prévoir dans l'évaluation Loi 25. |
| Recommandations d'ajustement | – | 5 | Règles de Dom requises. |

### Compte, vente et administration

| Fonction | Statut | Détail |
|---|---|---|
| Gratuit / Premium par fonction, avec limite par jour | 1 | Admin › Forfaits. Changement en une minute, inscrit au journal des actions. |
| Premium offert à un membre jusqu'à une date | 1 | Admin › Membres. Sans Stripe. **Bonne base pour l'essai de 7 jours.** |
| Paiement Premium sur notre page | 1 en bac à sable | Un paiement complet réussi le 8 décembre (12 mois). |
| Verrou qui nomme la fonction et y ramène après le paiement | 1 | 10 liens dans l'app (`upgradeHref`, `web/src/lib/carry.ts`). |
| Invitations au bon moment, avec fréquence et refus | 5 | Seuls les verrous existent. |
| Essai Premium de 7 jours | 5 | |
| Courriels (bienvenue, mot de passe, relance) | 2 | Endormis par décision de Yan, jusqu'au domaine. |
| Mesure d'audience (GTM) | 2 | Endormie. Consentement en place. |

## 3. Paiement et abonnement

« Test » = couvert par un test automatisé avec un faux Stripe. « Bac à sable » = vu dans le vrai Stripe, en mode test.

| Point du mandat | Résultat | Preuve |
|---|---|---|
| Choix du forfait gardé à l'inscription | Bon | Test navigateur |
| Choix gardé à la connexion | À confirmer | Même mécanisme (`suivant`), pas de test propre |
| Paiement intégré | Bon pour Premium | Bac à sable, 8 décembre |
| Paiement hébergé | Bon en repli | Utilisé quand la clé publique manque |
| Paiement accepté, permissions activées | Bon | Test et bac à sable |
| Carte refusée à l'achat | Pas essayé en vrai | Message simulé en test seulement |
| Authentification additionnelle (3D Secure) | Pas essayé | Gérée par Stripe; carte `4000 0025 0000 3155` |
| Webhooks | Bon | Signés, rien en attente chez Stripe le 29 décembre |
| Avis reçus en double | Bon | Test |
| Avis reçus dans le désordre | **Trouvé, corrigé (#156)** | Un vieil avis pouvait redonner Premium |
| Annulation à la fin de la période | Bon | Bac à sable. L'écran du portail n'a pas été essayé |
| Renouvellement, expiration réelle | Pas essayé | Exige d'avancer l'horloge de test, impossible avec mes accès |
| **Renouvellement refusé** | **Trouvé, corrigé (#156)** | Bac à sable, voir ci-dessous |
| Changement de forfait, prorata | Bon | Simulé dans le bac à sable le 28 décembre (B-10) |
| Remboursement | Bon | Bac à sable, 1 $ |
| **Double abonnement** | **Trouvé, corrigé (#156)** | Bac à sable |
| Double comptage des revenus | Couvert par B-22 | Chaque paiement s'inscrit une fois |
| Apple Pay, Google Pay | Configuration manquante | `iamnutrition.netlify.app` n'est pas dans les domaines de paiement |
| Contestation de carte (« dispute ») | Non gérée | À traiter à la main |

**Ce qui se passait après un renouvellement refusé.** Essai du 29 décembre dans le bac à sable :
- Le membre perd Premium tout de suite. L'app lui remontre les forfaits, sans bouton pour changer sa carte.
- S'il en achète un, Stripe accepte un deuxième abonnement et continue d'essayer la carte pour le premier (nouvel essai
  prévu deux jours plus tard). Risque : payer deux fois.
- S'il supprime son compte, l'abonnement reste vivant chez Stripe.
- Même annulé dans Stripe, sa facture impayée gardait un prochain essai de paiement programmé.

## 4. Configurations manquantes

| Quoi | Où | Effet tant que c'est absent |
|---|---|---|
| Domaine de paiement | Stripe › Domaines des moyens de paiement | Pas d'Apple Pay ni de Google Pay sur notre page |
| `invoice.payment_failed` au webhook | Stripe | Les paiements refusés ne sont pas comptés. À ajouter au déploiement de B-22 (Claude) |
| Relances automatiques | Stripe › Revenue recovery | Réglages par défaut de Stripe, non vérifiés |
| `Push__PublicKey`, `Push__PrivateKey` | Railway | Aucun rappel |
| `MealPhoto__Provider`, `MealPhoto__ApiKey` | Railway | Trois fonctions IA cachées |
| `Email__*` | Railway | Aucun courriel, dont **mot de passe oublié** |
| `NEXT_PUBLIC_GTM_ID` | Netlify | Aucune mesure des visites ni des sources |
| Taxes, compte réel, prix, portail | Stripe | Aucun vrai paiement possible |

## 5. Écarts entre le site et le produit

| Ce que dit le site | La réalité | Quoi faire |
|---|---|---|
| « Créer tes propres plans d'entraînement » réservé à Premium (PR #154, pas en ligne) | Gratuit aujourd'hui | Corriger avant la fusion. Signalé dans la PR |
| « Rappels sur ton téléphone » disponible (Tarifs, `FREE_FEATURES`) | Éteint en production | Retirer, ou ajouter les clés |
| « Analyses avancées » et « Recettes exclusives » : en développement | Rien n'est commencé | « À venir », ou retirer |
| « Plan de repas hebdomadaire personnalisé » | Le membre le compose ou suit un plan type ajusté | Dire « compose ta semaine » |
| Coaching IA, défis, support prioritaire : à venir | Aucun travail, aucune tâche | Retirer jusqu'à une décision |
| « Programmes d'entraînement de l'équipe » | 3 exemples non validés | Validation de Dom avant d'en faire un argument |

## 6. Risques de facturation

1. **Double abonnement et facture qui survit au compte** : #156.
2. **Deux pages de paiement ouvertes** : #156 ferme l'ancienne. Il reste une fenêtre de l'ordre de la seconde.
3. **Aucun délai de grâce** : une carte expirée coupe Premium à la minute, alors que Stripe réessaie pendant des jours. Décision de Yan.
4. **Taxes** : rien n'est perçu. À régler avant le premier vrai paiement.
5. **Contestation de carte** : ni alerte, ni retrait de la ristourne du pro.
6. **MRR surévalué** : il comptait les testeurs et l'équipe. Corrigé dans B-22.

## 7. Mesure de la conversion

Règle : un fait qui existe déjà dans la base n'est pas copié ailleurs. Un paiement vient seulement d'un avis signé de Stripe.

| Événement demandé | Où il est | État |
|---|---|---|
| `sign_up`, `profile_completed`, `first_meal_logged` | Base, « Parcours des nouveaux membres » | En place |
| `first_activity_logged`, `first_week_completed` | Dans la base, pas encore affichés | B-23 |
| `premium_checkout_started`, `shop_checkout_started` | Registre `CommerceEvents` | B-22 |
| `premium_purchase`, `shop_purchase`, `subscription_renewed`, `refund` | Registre | B-22 |
| `subscription_cancelled`, `subscription_reactivated`, `subscription_expired` | Registre | B-22 |
| `payment_failed` | Registre | B-22, et l'avis à cocher chez Stripe |
| `pricing_view`, `select_plan` | Mesure d'audience (site public) | `select_plan` en place, `pricing_view` dans #154; dorment avec GTM |
| `premium_feature_view`, `premium_prompt_view`, `_click`, `_dismiss` | À créer avec les invitations | B-26 |
| `trial_started`, `trial_activated`, `trial_expired` | À créer avec l'essai | B-25 |

`subscription_reactivated` veut dire « annulation reprise avant la fin ». Un ancien abonné qui revient compte comme un achat.
S'ajoute `subscription_changed` : un changement de durée qui a été facturé.

**Affiché par B-22** : paiements ouverts puis conclus, encaissé et remboursé (avant taxes), Premium et boutique séparés, MRR,
ARR, revenu par abonné, durées choisies, renouvellements, annulations, fins, paiements refusés, sur 7, 30 ou 90 jours.

**Manque encore (B-23)** : rétention J1 à J90, période libre, cohortes, attrition, filtres par forfait. Source, campagne et
appareil : rien n'est enregistré à l'inscription. **Les faits ne remontent pas dans le temps** : le registre commence à son
déploiement. Les objectifs de la stratégie (10 %, 80 %, 7,5 %…) restent donc des hypothèses.

## 8. Ce que ChatGPT peut utiliser tout de suite

**À dire sans réserve pour Premium** : compose ta semaine de repas · la liste d'épicerie se fait à partir de ton plan ·
des plans types ajustés à tes cibles · tes vitamines et minéraux dans le bilan de la semaine.

**À dire pour Gratuit** : calcul des besoins · journal et scan · tes aliments et recettes · activités et calories · tes propres
plans d'entraînement · poids, eau, habitudes · bilan de la semaine.

**À ne pas promettre** : menus générés, programme sur mesure, substitutions suggérées, exclusions alimentaires, séances guidées,
minuterie, photo du repas, rappels, analyses avancées, connexions Strava ou montres, essai gratuit de Premium.

**Interfaces à réutiliser**
- `PREMIUM_LIST` et `FREE_FEATURES` (`web/src/lib/content.ts`) : la source des avantages. Tarifs a sa propre copie : à relier.
- `can(me, code)` : ce membre a-t-il la fonction? Codes : `meal-plans`, `plan-templates`, `micronutrients`, `training-programs`,
  `training-plans`, `meal-photo`, `sentence`, `recipe-ideas`. `me.off` : ce que le serveur ne peut pas offrir.
- `upgradeHref(clé, retour)` : lien vers Abonnement qui nomme la fonction et y ramène après le paiement.
- `useCheckout().choose(forfait)` : le seul chemin vers le paiement. `track(nom)` : site public et pages d'achat seulement.
- Prix : `PLANS` (`web/src/lib/format.ts`), jamais recopiés.

## 9. Intégrations sportives

Première lecture. Les conditions de Strava n'ont pas pu être ouvertes d'ici : à relire en entier avant tout engagement.

| Service | Possible avec notre app web? | Obstacle principal |
|---|---|---|
| Strava | Oui | Abonnement Strava requis pour le développeur; 10 membres sans examen, jusqu'à 9 999 après examen ([FAQ](https://communityhub.strava.com/developers-knowledge-base-14/strava-api-faq-12906)). Données visibles **par le membre seulement**, donc pas dans le portail pro ([Strava](https://support.strava.com/en-us/articles/15401608-api-agreement-update-how-data-appears-on-3rd-party-apps)). Usage avec l'IA interdit, selon plusieurs développeurs. |
| Garmin | Oui, après approbation | Accès réservé aux entreprises approuvées; des développeurs rapportent des demandes [en pause depuis des mois](https://forums.garmin.com/apps-software/mobile-apps-web/f/garmin-connect-mobile-andriod/441607/garmin-connect-api-access-paused-for-months-what-are-startups-supposed-to-do). |
| Fitbit | Oui, par Google Health | L'ancienne API est fermée depuis novembre 2026. La nouvelle exige un examen de sécurité et de confidentialité ([Google](https://developers.google.com/health/about)). |
| Oura | Oui | 10 utilisateurs avant l'approbation d'Oura ([documentation](https://cloud.ouraring.com/v2/static/json/openapi-1.28.json)). |
| Apple Santé, Health Connect | Non | Application native obligatoire. |

**Recommandation** : Strava d'abord, en projet pilote de 10 membres. À régler avant d'écrire du code : ses conditions sur la
conservation des données et leur combinaison avec la nutrition, et la règle de Dom contre le double comptage (B-12).

## 10. Plan d'exécution

| Ordre | Tâche | Qui | Dépend de |
|---|---|---|---|
| P0 | B-21 Abonnement en retard (#156) | Claude | Relecture de ChatGPT |
| P0 | B-22 Registre des ventes, Premium et boutique séparés | Claude | B-21 |
| P0 | B-24 Textes du site conformes à cette matrice | ChatGPT | – |
| P0 | B-23 Rétention, cohortes, période libre, attrition | Claude | B-22 |
| P1 | B-26 Invitations au bon moment : logique, fréquence, refus, mesure | Claude (logique), ChatGPT (visuel) | B-22 |
| P1 | B-27 Sept premiers jours | Partagé | B-26 |
| P1 | B-25 Essai de 7 jours, éteint par défaut, avec groupe témoin | Claude | B-23, décisions de Yan |
| P2 | B-28 Entraînement : séance guidée, repos, « la dernière fois » | Claude | Validation de Dom pour le contenu |
| P2 | B-29 Strava, projet pilote | Claude | Conditions de Strava, compte de Yan |
| P3 | B-30 I AM Adapt : étude d'architecture | Partagé | B-12, règles de Dom |

L'essai vient après la mesure, sinon on ne saura pas s'il fonctionne.

## 11. Ce qui attend Yan

1. **Délai de grâce** après un paiement refusé. Recommandation : garder Premium 7 jours.
2. **« Mes plans d'entraînement »** : gratuit ou Premium? Recommandation : gratuit jusqu'à ce que B-28 donne une raison de payer.
3. **Rappels** : deux clés à ajouter dans Railway. C'est le seul moyen de ramener un membre tant que les courriels dorment.
4. **Fonctions IA** : une clé Anthropic dans Railway. Ce sont les trois avantages Premium les plus faciles à montrer.
5. **Dom** : valider les 5 plans types, les 3 programmes, les 47 exercices et les 12 mouvements de la page Exercice.
6. **Essai de 7 jours** : la règle actuelle dit « pas d'essai Premium ». Confirmer avant B-25 : qui y a droit, et la part du groupe témoin.
7. Le domaine, l'entité légale et les taxes, avant tout vrai paiement (backlog, section 2).
