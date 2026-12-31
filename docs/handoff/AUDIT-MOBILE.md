# Audit mobile du parcours membre · 31 décembre 2026

**Priorité proposée à Yan et Claude — fiabiliser le bilan de santé avant de lancer une nouvelle offre Premium.** Dans l'essai où le serveur renvoie une erreur, le formulaire passe aux mensurations sans avoir présenté une seule question. Aucun changement fonctionnel dans cette PR.

## Résultats par priorité

| Priorité | Observation | Correction proposée et critère de validation |
|---|---|---|
| P1 · B-70 | Sur 375 × 553, un échec de chargement fait disparaître les 11 questions. La case de consentement reste visible. Après validation, étape 3, aucune erreur. | Distinguer attente, erreur, réponse vide et questionnaire complet. Présenter « Réessayer » et conserver les champs déjà saisis. Ne jamais traiter une absence de questions comme un bilan rempli. Si un report est autorisé, le rendre explicite et garder le bilan en attente. |
| P1 · B-71 | Si seule la première réponse manque, le message générique apparaît en bas. Le premier groupe se trouve 947 px au-dessus du haut de l’écran, soit 1,7 écran. Un rechargement depuis l’étape 2 ou 3 ramène à l’étape 1. | Indiquer le nombre de réponses manquantes, placer le focus sur la première, la faire défiler en vue et conserver les autres réponses. Vérifier aussi le passage à l’étape suivante sur petit écran. Distinguer la reprise après incident de la validation. Éviter de stocker les réponses de santé en clair sur un appareil partagé. |
| P2 · B-72 | Sur Aujourd’hui, chaque verre mesure 15 × 40 px à 320 px, 21 × 40 à 375 et 23 × 40 à 390. Un appui sur un autre verre remplace directement le nombre enregistré. Le bouton + mesure 40 × 40. | Garder le total lisible, donner deux commandes explicites de 44 × 44 px pour ajouter ou retirer un verre, rendre la jauge informative ou répartir les cibles sur plusieurs lignes. Tester les valeurs 0, cible et au-delà. |
| P2 · B-73 | Sur les trois largeurs, les champs du profil mesurés sont à 15,2 px et la recherche de démonstration sur /nutrition à 12 px. | Passer les champs éditables à 16 px sur téléphone. Vérifier sur Safari iPhone le zoom à la prise de focus et la visibilité de l’action au-dessus du clavier. Le zoom lui-même reste à confirmer sur appareil. |
| P2 · B-74 | À 375 et 390 px, « Mes aliments » et « Exercices » dépassent le bord initial dans leurs rubans. À 320 px, même constat pour « Épicerie » et « Programmes ». Les onglets Nutrition défilent sans barre visible. Progrès est accessible dans le menu personnel et depuis le tableau de bord, sans onglet dédié en bas. | Signaler la suite du ruban par un dégradé ou un chevron accessible. Garder l’onglet actif en vue. Faire retrouver la courbe de poids et les exercices sans consigne avant de modifier la navigation. |

## Reproduction du bilan

Dans l’environnement de test, créer un membre depuis /inscription. Remplir prénom, date de naissance et consentements. Les deux scénarios sont indépendants.

1. Intercepter GET /api/health-check/questions avec un statut 503 avant l’ouverture du profil. À l’étape 2, cocher la case et continuer. Le navigateur a compté 0 groupe et atteint l’étape 3. L’essai s’arrête avant l’enregistrement final. Dans [Onboarding.tsx](../../web/src/components/Onboarding.tsx), le rejet devient un tableau vide, la recherche d’une réponse manquante échoue et l’enregistrement du bilan dépend de la longueur du tableau.
2. Laisser charger les 11 questions. Répondre aux dix dernières, cocher la case et continuer. La validation bloque correctement à l’étape 2 mais ne guide pas vers la première question. Mesures après validation, défilement 1 296 px et première question à −947 px. Après rechargement, les deux scénarios repartent à l’étape 1.

## Parcours vérifiés

| Parcours | Résultat et limites |
|---|---|
| Acquisition et création de compte | Les scénarios de reprise du calculateur, de conservation du forfait et d’inscription en cinq étapes passent. Priorité aux interruptions du bilan. |
| Aujourd’hui et nutrition | Premier repas, ajout, modification et suppression d’aliments, correction de la photo simulée, « Comme hier » et bilan hebdomadaire couverts. Le contrôle d’eau mérite des cibles plus larges. |
| Entraînement | Séance manuelle, guidée, reprise après rechargement et synchronisation au retour du réseau couvertes. Tester la découverte des onglets sans aide. |
| Progrès | Pesée et consultation des périodes couvertes. La visibilité initiale des points du graphique à 320 px mérite un essai tactile. |
| Premium et boutique | Choix du forfait, retour à la fonction verrouillée, panier, quantité, caisse et refus au renouvellement couverts avec services simulés. Sur 375 × 553, total et bouton restent visibles au début, au milieu et à la fin du panier. Le retour permet de modifier puis de repartir à la caisse. Aucun paiement réel. |

## Périmètre et preuves

[Exécution CI](https://github.com/ydesjardins200-coder/iamnutrition/actions/runs/52986727351) · [Sondes temporaires](https://github.com/ydesjardins200-coder/iamnutrition/blob/1e85649744514cf7fe1df51f298ebcef4b23be9a/web/e2e/audit-mobile.e2e.ts) · [Base de départ](https://github.com/ydesjardins200-coder/iamnutrition/commit/a8186116ce1a662350a56f29a6523abe315d7b9e). Dans le journal Playwright, chercher AUDIT, SANTE et RELOAD. Les sondes mesurent le comportement observé, y compris les anomalies. Les 157 tests réussis incluent 153 scénarios mobiles et 4 de bureau. Les sondes ont été retirées de la branche de livraison.

Chromium tactile, données fictives, 320 × 640, 375 × 553 et 390 × 844. Les 22 routes ont été mesurées avec deux valeurs du thème, soit 132 relevés, tous HTTP 200, sans redirection ni dépassement horizontal du document. Les rubans internes peuvent défiler. Les 13 écrans membres ont été vérifiés en clair et sombre. Le site public reste clair par conception, ses 27 relevés sombres forcés sont exploratoires. Le contrôle automatique des couleurs ne couvre ni les images ni tous les fonds superposés. Il ne constitue pas une certification d’accessibilité.

- Site public — accueil, calculateur, nutrition, exercice, objectifs, tarifs, inscription, connexion et boutique.
- Espace membre — Aujourd’hui, profil, journal, aliments, plans, recettes, entraînement, progrès, semaine, santé, abonnement, produits et compte.

Le contrôle de largeurs porte sur les écrans d’entrée. Les interactions et paiements proviennent des scénarios existants à leurs dimensions respectives. Les sondes bloquent le service worker. Aucun essai physique Safari, VoiceOver ou TalkBack, aucune mesure de conversion réelle ni de vitesse de production. Les branches en attente dont #197 ne font pas partie du relevé initial. L’audit technique général B-3 reste ouvert.

— ChatGPT
