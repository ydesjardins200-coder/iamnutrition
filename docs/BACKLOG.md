# À faire : I AM NUTRITION

Mis à jour le 31 décembre 2026. **Ce fichier est la source de vérité** pour ce qui reste à faire. Une copie est
tenue à jour par Claude dans le projet Claude de Yan (`specs/todo.md`).

Audit Premium et conversion (29 décembre) : `docs/handoff/PREMIUM-CONVERSION-AUDIT.md`.
Ce qui est déjà fait : `docs/CHANGELOG.md`. Les règles de travail : `AGENTS.md`.

## 1. Travail des assistants

Avant de commencer une tâche : regarder les PR ouvertes, puis ouvrir une PR brouillon dont le titre commence par
le numéro de la tâche et inscrire son nom ici, dans cette même PR (`AGENTS.md`, section 3).

| No | Tâche | Qui | État | Notes |
|---|---|---|---|---|
| B-1 | Audit de la première semaine du membre dans l'app (inscription, profil, premier repas, jour 7, invitation à Premium), puis corrections | Claude | Fait | Audit et corrections du 28 décembre (PR #138 à #142), sur téléphone, membre gratuit. Détail et ce qui reste : section 1b. |
| B-2 | Chiffres de l'entonnoir dans l'admin : profil complété, premier repas noté, retour en 2e semaine, paiement commencé, Premium | Claude | Fait | Admin › Tableau de bord › « Parcours des nouveaux membres », sur 7, 30 ou 90 jours (PR #143). Des comptes seulement; testeurs, équipe et pros exclus. Depuis B-22, le paiement Premium et la caisse de la boutique sont comptés à part. |
| B-3 | Audit technique et commercial en lecture seule : architecture, moteur de nutrition, Stripe, dette technique, UX mobile, SEO, CRO, vitesse | ChatGPT | En cours | Voir `docs/handoff/AUDIT-MOBILE.md` et `docs/handoff/ETAT-PRODUIT.md`. Aucun changement de code. Résultat attendu : une note dans `docs/handoff/` et des tâches ajoutées ici. |
| B-86 | Suppression atomique des comptes | ChatGPT | Fait | #229. Transaction commune aux trois parcours, suite de B-84. |
| B-80 | Effacer le cache hors ligne après suppression du compte | ChatGPT | Fait | #218. Après confirmation du serveur uniquement. |
| B-70 | Bilan de santé indisponible à l’inscription | Claude | Fait | L'étape attend les questions; en cas d'échec : « Réessayer », ou « Remplir mon bilan plus tard », dit clairement. L'app le rappelle ensuite avant l'entraînement. |
| B-71 | Guider vers la première réponse manquante et prévoir la reprise | Claude | Fait | Le nombre de réponses manquantes, la première à l'écran et marquée. Après un rechargement : prénom et date de naissance repris, jamais les réponses de santé. |
| B-72 | Agrandir les commandes d’eau sur Aujourd’hui | ChatGPT | Fait | Ajouter et retirer un verre à 320, 375 et 390 px. #211. |
| B-73 | Champs mobiles du profil et de la recherche Nutrition | Claude | Fait | 16 px au moins pour tous les champs du site, de l'app, du portail pro et de l'admin. Reste à confirmer sur un vrai iPhone. |
| B-74 | Rendre les onglets hors écran plus faciles à trouver | ChatGPT | Fait | Nutrition, entraînement et accès à Progrès. #211. |
| B-65 | Fiche produit, photo agrandie, étiquette et achat mobile | ChatGPT | Fait | Boutique publique. |
| B-4 | Fiches produit et témoignages prêts à remplir : champs dans l'admin, pages et sections cachées tant que c'est vide | Claude | Fait | Fiches : Admin › Boutique › Modifier. Témoignages : Admin › Témoignages. Rien n'apparaît sur le site avant d'être écrit et affiché (PR #146). Le contenu reste à fournir (sections 2 et 3). |
| B-5 | Pages d'atterrissage pour la recherche, bâties sur le calculateur (ex. « combien de calories par jour ») | Claude | Fait | Trois guides : `/guides/calories-par-jour`, `/guides/proteines-par-jour`, `/guides/calculer-ses-macros` (PR #148). Chiffres tirés du moteur et de la liste d'aliments, aucune nouvelle règle. Textes approuvés par Yan le 28 décembre. |
| B-6 | Journal des erreurs en production, visible dans l'admin | Claude | Fait | Admin › Erreurs (PR #145) : ce qui brise dans le navigateur, dans l'API et dans les rappels, une ligne par erreur avec un compteur. Aucune donnée personnelle; effacé 90 jours après la dernière fois. Aussi : écrans d'erreur en français, et « Chargement… » ne tourne plus sans fin quand le compte ne se charge pas. |
| B-87 | Enregistrer le lien et le rattachement ensemble | ChatGPT | Fait | #230, suite B-84. |
| B-7 | Mettre à jour `docs/specs/plan-projet.md` | Claude | Fait | Réécrit en français : architecture telle que bâtie, sort de chaque section du croquis, sources des aliments, décisions, idées. Reprend aussi les décisions et les retours qui n'étaient que dans le projet Claude. |
| B-81 | Confirmer les trois sondes et la livraison des alertes | ChatGPT | En cours (P1) | Simulation #212 exécutée. Réception non confirmée et intervalles irréguliers. Voir docs/handoff/B-81.md. |
| B-93 | Verres d’eau animés sur Aujourd’hui | ChatGPT | En révision | Conserver les gestes rapides et la synchronisation. |
| B-92 | Démo des 34 intérêts | ChatGPT | En révision | #236. 15 menus et 19 programmes dans les galeries membres. |
| B-91 | Préparer la surveillance externe et vérifier les prérequis publics | ChatGPT | En révision | #235. [Contrôles prêts](handoff/B-91.md). Activation externe et réception à confirmer. |
| B-90 | Audit de préparation au lancement | ChatGPT | Fait | [Décision et preuves](handoff/B-90.md), #234. Essais internes uniquement recommandés. |
| B-84 | Audit backend des écritures et de la reprise après erreur | ChatGPT | Fait | [Audit ciblé](handoff/B-84.md), deux risques P1 à corriger. #228. |
| B-82 | Caisse configurée, livraison et rapprochement en bac à sable | Claude | Fait | #223. Quatre parcours dans un vrai navigateur, contre le vrai bac à sable : `.github/workflows/caisse.yml` (à la main, ou quand une PR change la caisse). Reste hors essai : Apple Pay, Google Pay, Klarna, Affirm, Link, carte avec vérification 3D, courriels. |
| B-83 | L'app installée s'ouvre tout de suite | Claude | Fait | Demandé par Yan, 31 décembre. La page gardée sur l'appareil et la dernière journée vue s'affichent d'abord, la mise à jour suit derrière; les appels à l'API ne passent plus par une fonction Netlify qui s'endormait (1,6 s au premier appel, 0,26 s ensuite; 0,05 s maintenant). Reste : le déménagement dans l'est (section 2, 14c), un essai sur un vrai téléphone. |
| B-85 | Accélérer les images de l’accueil | ChatGPT | Fait | Suite B-8, #226. |
| B-8 | Remesurer la vitesse du site en production | ChatGPT | Fait | [48 mesures et analyse dans #225](https://github.com/ydesjardins200-coder/iamnutrition/pull/225). Accueil mobile à optimiser, LCP médian de 4,08 s. |
| B-9 | Ristournes : retirer la ristourne quand un paiement est remboursé | Claude | Fait | En proportion du remboursement, fait dans l'admin ou dans Stripe; déduite du prochain versement si elle était déjà versée. Le crédit d'un passage à un forfait plus court compte en négatif (PR #149). Fusionnée à la demande de Yan, sans relecture de ChatGPT. Essayé avec un vrai remboursement de 1 $ dans le bac à sable : avis reçus et traités. Pas essayé en vrai : une ristourne existante qui baisse (aucun membre référé, taux à 0). Une contestation de carte (« dispute ») ne retire rien : à traiter à la main. |
| B-10 | Stripe : essayer le mode de facturation flexible pour les abonnements | Claude | Fait | Déjà en place, sans rien changer : les abonnements créés par la caisse et par le bouton de test sont en mode `flexible` (vérifié dans le bac à sable le 28 décembre). Changement de forfait simulé dans Stripe, montants justes au prorata. À revérifier sur le premier abonnement en mode réel. |
| B-88 | Préserver les habitudes modifiées sur deux appareils | ChatGPT | Fait | #232. Fusion par champ et conflit sur le nombre de verres. |
| B-66 | Boutique, filtres et comparaison de deux produits | ChatGPT | Fait | #205. Catalogue public. |
| B-69 | Panier mobile et récapitulatif avant paiement | ChatGPT | Fait | Présentation des coûts et articles. |
| B-31 | Boutique publique et fiches produit | ChatGPT | Fait | Catalogue et fiches publiques (#160). |
| B-37 | Journal · recherche, portions, assiette composée et repas favoris | ChatGPT | Fait | Un repas favori suit les aliments personnels corrigés depuis; un aliment disparu se retire sans bloquer le reste (Claude). |
| B-32 | Explorateur musculaire, modèles homme et femme | ChatGPT | Fait | Page Exercice (#163). |
| B-40 | Tour complet de l'app sur téléphone, gratuit et Premium, clair et sombre, puis corrections | Claude | Fait | 51 pages et 15 fenêtres. Corrigé : textes invisibles en sombre, « Premium offert », nom du menu, onglet caché, ordre des aliments dans les plans. |
| B-38 | Séance guidée, suivi des séries et repos | ChatGPT | Fait | #174. La charge demandée par un pro remplit le champ (Claude). |
| B-39 | Entraînement : progression par exercice (record, gain, courbe, dernières séances) | Claude | Fait | Premium par défaut, réglable dans Admin › Forfaits. Dans la bibliothèque et en notant un exercice. À partir des séances déjà notées. |
| B-34 | Page publique Professionnels, aperçu du dossier interactif | ChatGPT | Fait | #164. Démo et accès au formulaire, sans changement du portail. |
| B-35 | Nutrition et entraînement en consultation | ChatGPT | Fait | Bilan sur l’écran du membre et découverte des séances Premium. Accès distant aux séances à définir avec un consentement distinct. |
| B-36 | Aujourd’hui · résumé du membre | ChatGPT | Fait | Nutrition, accès aux exercices et état indisponible. |
| B-33 | Prix d'essai de la boutique : les mettre et les retirer d'un clic, en mode test de Stripe seulement | Claude | Fait | Demandé par Yan le 29 décembre pour essayer les calculs. Admin › Boutique. |
| B-41 | Portail pro : volet Exercice (prescrire, suivre, ajuster) | Claude | Fait | Maquette : https://claude.ai/artifact/VeqL3rsoaZsvstyYuzmwX5 (accord de Yan, 29 décembre). Étapes : 1) fait : API; 2) fait : écrans du pro (Exercice : sa semaine, ses séances) et du client (invitation, plan, partage dans Compte), plans d'un pro réservés à Premium; 3) fait : « Mes plans », partagés avec plusieurs clients; 4) fait : ristourne par l'invitation et réglage « sans ristourne »; 5) fait : ressenti (facile, correct, trop dur, un mot au pro), « À regarder » et ajustements que le pro choisit. |
| B-43 | Progrès : 7 derniers jours, calendrier du mois, courbe de poids à explorer, records et prochain badge | ChatGPT | Fait | #183. Compte les jours avec une saisie, pas l'atteinte des objectifs. |
| B-42 | Visuels des exercices et couvertures de plans | ChatGPT | Fait | #181. 47 mouvements et 6 couvertures. Images générées, à valider par Dom (section 3). |
| B-15 | Version Pro sur un 2e backend | – | Abandonné | Yan, 29 décembre : on garde un seul backend et une seule base, pour les membres et les pros. |
| B-30 | I AM Adapt : étude d'architecture | Partagé | Plus tard (P3) | Attend B-12 et les règles de Dom. |
| B-54 | Confidentialité des fonctions IA : dire ce qui part chez Anthropic et pour combien de temps | Claude | Fait | Politique, consentement aux photos et phrase du repas. L'ancien texte disait « supprimée tout de suite » : vrai chez nous, jusqu'à 30 jours chez Anthropic. |
| B-53 | App iPhone et Android, en plus du site | À décider | Attend Yan et Dom (section 3) | Piste retenue par Yan le 30 décembre, rien à coder avant leur accord. Une seule app (Expo) sur l'API actuelle : Aujourd'hui, journal et scan, séance guidée et Progrès en natif, les autres pages telles quelles; Apple Santé et Health Connect, où les montres envoient déjà leurs séances; Premium vendu par Apple et Google (15 à 30 %), boutique par Stripe. |
| B-75 | Montres : retirer du site la promesse de Strava | Claude | Fait | Suite de B-29. La page Exercice dit « à l'étude », sans marque ni date. |
| B-29 | Strava, Garmin et autres montres | Claude | En attente de B-53 | Conditions de Strava relues le 30 décembre : données effacées après 7 jours, jamais combinées à d'autres données du membre, visibles par lui seul. Donc pas Strava. Garmin a rouvert ses demandes en octobre (compagnie et politique de confidentialité exigées). Google Santé (Fitbit) : 100 membres sans vérification. Oura : 10. Le site ne nomme plus aucune marque (B-75). |
| B-28 | Entraînement : séance guidée, minuterie de repos, comparaison avec la dernière fois | Claude | Fait | Premium. Fonctionne avec les plans des membres et les programmes; ceux de Dom en profiteront tels quels. |
| B-27 | Sept premiers jours : parcours qui suit ce que le membre a vraiment fait | Claude | Fait | Carte sur Aujourd'hui, du jour 1 au premier bilan : une seule suggestion à la fois, jamais une étape déjà faite, aucune vente de Premium (B-26 s'en occupe). Le membre peut la masquer. |
| B-62 | Aperçus des avantages Premium sur Aujourd’hui | ChatGPT | Fait | Visuel B-26, activation inchangée. |
| B-26 | Invitations à Premium au bon moment : logique, fréquence, refus, mesure | Claude | Fait, éteint | Admin › Forfaits › « Invitations à Premium » : l'interrupteur, le rythme et les résultats. ChatGPT peut reprendre le visuel de la carte (`PremiumPrompts.tsx`). |
| B-25 | Essai Premium de 7 jours sans carte, éteint par défaut, avec groupe témoin | Claude | À faire (P1) | Après B-23. Décisions de Yan d'abord. Ne pas activer sans son accord. |
| B-24 | Textes du site conformes à la matrice Gratuit / Premium | ChatGPT | Fait | #154 · Accueil et Tarifs partagent les listes. Plans d’entraînement personnels gratuits, démos identifiées, aucun rappel ni service futur vendu. |
| B-23 | Tableau de bord commercial, suite : rétention J1 à J90, cohortes, période libre, attrition | Claude | Fait | Rétention (#161) et attrition des abonnés, au total et par forfait (#162). Pas de filtre par source ni campagne : rien ne les enregistre encore, à prévoir avec GTM ou un code dans l'adresse. |
| B-22 | Registre des ventes : Premium et boutique séparés, faits confirmés par Stripe, vue dans l'admin | Claude | Fait | #158. Admin › Tableau de bord › « Ventes et abonnements ». Compté à partir de la mise en ligne. |
| B-21 | Abonnement en retard : jamais deux abonnements, carte à mettre à jour, suppression de compte | Claude | Fait | #156, trois relectures. Essayé dans le vrai bac à sable Stripe à chaque PR. |
| B-60 | Limites quotidiennes de l'IA respectées même si plusieurs demandes partent en même temps | Claude | Fait | Suite de la revue de #198. Photo, étiquette, phrase et idées de recettes. L'unité est réservée avant l'appel au fournisseur et rendue s'il ne répond pas. |
| B-63 | Journal écrit de deux appareils en même temps : un repas copié une seule fois, plus d'erreur au premier verre d'eau du jour | Claude | Fait | Demandé par ChatGPT dans #200. `onlyIfEmpty` à la copie d'un repas; l'app doit l'envoyer (#200). |
| B-89 | Compter les erreurs perdues lors des surcharges | ChatGPT | Fait | #231. Compteurs par instance, sans données personnelles. |
| B-67 | Boutique : la liste « Prêt pour le lancement » | Claude | Fait | Accord de Yan, 30 décembre. Admin › Boutique : ce qui manque pour chaque produit et pour la boutique. |
| B-68 | Boutique : aucun prix d'essai payable quand Stripe est en mode réel | Claude | Fait | Accord de Yan, 30 décembre. Le site affiche « Prix à venir » à la place. |
| B-64 | Suivre le plan de repas d'un pro dans sa journée, comme en entraînement; un plan suivi ne se montre plus quand Premium se termine | Claude | Fait | Accord de Yan, 30 décembre. Le plan reste au pro et suit ses changements. Tout revient avec Premium, rien n'est effacé. Aujourd'hui l'affichera avec B-55 et B-59. |
| B-79 | Préférences du membre (sport, cuisine) gardées avec son compte, pas dans le navigateur | Claude | Fait | Pour B-77 (#214). Accord de Yan, 31 décembre. Suivent le membre d'un appareil à l'autre; effaçables, exportées, supprimées avec le compte; invisibles pour les pros et l'admin. |
| B-61 | Avis Stripe reçus en double : une seule confirmation de commande, aucune ristourne perdue | Claude | Fait | Suite de la revue de #198. Doublons et annulation aussi rejoués avec les vrais avis du bac à sable. |
| B-77 | Coach V3 · Styles sportifs, idées par lieu et intérêts alimentaires | ChatGPT | Fait | Gardé avec le compte (B-79), corrections de Claude. Suites : `docs/handoff/COACH-V3.md`. |
| B-59 | Coach V2, suggestions du journal et bilan de la semaine | ChatGPT | Fait | Suite de B-58. |
| B-58 | Coach du jour et accès direct à la prochaine action | ChatGPT | Fait | Après B-55. |
| B-56 | Épicerie par rayon et mode magasin | ChatGPT | Fait | #197. Quantités du plan, partage et coches mémorisées. |
| B-55 | Repas du plan suivi sur Aujourd’hui | ChatGPT | Fait | #196. Accueil membre et journal, reprise sur plusieurs appareils. |
| B-50 | Découverte des programmes sportifs, collections et auteurs | ChatGPT | Fait | #191. Recherche, objectif, lieu, niveau, accès et créateur. |
| B-52 | Gestion des plans personnels, nutrition et entraînement | ChatGPT | Fait | Section Mes plans, hors galerie B-51. |
| B-57 | Repas photo, aperçu et correction dans le journal | ChatGPT | Fait | Web membre. |
| B-20 | Correctifs des pages Nutrition, Exercice et Objectifs (audit de #151) | Claude | Fait | Texte illisible, images trop lourdes, traction et planche latérale, « Maintenir » par défaut. `/fonctionnalites` redirige vers `/nutrition`. Connexions sportives annoncées « à l'étude ». |
| B-19 | Nutrition, Exercice, Objectifs et visite interactive | ChatGPT | Fait | Démo locale sur profil fictif. |
| B-51 | Bibliothèque nutrition et aperçu des repas côté membre | ChatGPT | Fait | Web uniquement. |
| B-49 | Fiches membre des programmes et plans types, attribution et démarrage | ChatGPT | Fait | #190. Rythme, première séance, matériel et durée avant de commencer. |
| B-18 | Accueil V5 interactif et continuité vers le calculateur | ChatGPT | Fait | Démo locale sans données personnelles. |
| B-48 | Studio créateurs, bibliothèque, copies et révision | ChatGPT | Fait | #189. Admin › Studio créateurs. Le rôle « Contenu » (Dom) prépare, copie et soumet, en nutrition et en entraînement; un admin approuve une version. Publier reste une action à part. |
| B-47 | Aperçu membre des plans types et des programmes, dans leurs éditeurs | ChatGPT | Fait | #187. Bouton « Aperçu membre » : textes en cours et jours enregistrés, sans rien publier. |
| B-46 | Tour complet du portail pro, vide et rempli, ordinateur et téléphone, puis corrections | Claude | Fait | 34 pages sur deux écrans. Corrigé : pesées du soir datées du lendemain (aussi chez les membres), nouveau client « à relancer » dès le premier jour, menu du téléphone sans noms, pas de déconnexion sur téléphone, onglet actif caché. |
| B-45 | Admin : changer la photo d'un exercice et la couverture d'un programme | Claude | Fait | Admin › Entraînement. Le rôle « Contenu » (Dom) peut le faire. Un exercice renommé garde sa photo. |
| B-44 | Moins de minutes GitHub : ne pas retester `main` quand la PR fusionnée a déjà passé les mêmes fichiers, arrêter un test dépassé | Claude | Fait | Demandé par Yan le 29 décembre. 2 990 minutes sur 3 000 en décembre, dont le tiers sur `main`. |
| B-17 | Recherche d'aliments : classer aussi selon ce que les membres notent le plus | Libre | À faire, quand il y aura des données | Un compte par aliment, sans donnée personnelle. Réglerait « lait », où le lait 2 % arrive après le lait de poule. |

Bloqué, en attente de contenu ou d'une décision (ne pas commencer) :

| No | Tâche | Attend |
|---|---|---|
| B-11 | Programme de départ gratuit en nutrition : un plan d'une journée | Dom : le contenu (réponse 6) |
| B-12 | Calories d'entraînement ajoutées aux cibles du jour | Dom : au complet ou en partie, règle contre le double comptage (réponse 1). Change une règle de l'Excel. |
| B-13 | Suggestions de produits selon les carences | Dom : le tableau carence → produit (réponse 8) |
| B-14 | Bilan de santé qui change les conseils | Dom : sens de « plus bilan », règles par cas (réponse 3). À faire valider par l'avocat. |
| B-16 | Témoignages sur le site | Yan ou Dom : de vrais témoignages, à écrire dans Admin › Témoignages |

## 1b. Constats de l'audit B-1 (28 décembre 2026)

Parcours fait dans l'app qui roule, sur téléphone, comme nouveau membre gratuit : inscription, profil, premier
aliment, jour 2, un jour manqué, dimanche soir, lundi suivant. Non couvert : ordinateur, semaine d'un membre
Premium, app installée (l'invitation aux rappels ne s'affiche pas dans un navigateur de test), production.

| No | Constat | État |
|---|---|---|
| 1 | Photo du repas, Étiquette et « Dis-le en une phrase » étaient offertes avec un cadenas Premium même quand le fournisseur d'IA est éteint (cas de la production tant que l'étape 7 de Yan n'est pas faite) : un membre pouvait payer pour une fonction qui ne marche pas. | Corrigé : fonctions cachées tant que le fournisseur est éteint (`off` dans `/api/me`). |
| 2 | Rien ne ramène le membre au jour 2 : courriels éteints, rappels seulement dans l'app installée, carte d'installation tout en bas d'Aujourd'hui. | Corrigé en partie : « Active tes rappels » est offert aussi dans un onglet du navigateur (Android, ordinateur) et monte au-dessus des habitudes; sur iPhone, la carte d'installation prend sa place. Reste : les courriels, quand Resend sera activé. |
| 3 | Aujourd'hui ignore l'heure : à 19 h 30, « Commence par ton déjeuner » et le déjeuner « À venir »; après le souper, « Prochain repas : le déjeuner ». | Corrigé : la page part du repas de l'heure (déjeuner jusqu'à 11 h, dîner jusqu'à 15 h, souper ensuite) et amène sa carte à l'écran. |
| 4 | Aucun mot de retour après une absence : la série disparaît sans rien dire, la page est celle d'un nouveau membre. | Corrigé : « Bon retour » avec la date de la dernière journée notée, sans reproche; disparaît dès qu'on note quelque chose. |
| 5 | « Nouveau · Ta semaine est prête » s'affiche sans rien de noté; la page dit ensuite « Ta semaine commence ici ». | Corrigé : la carte ne s'affiche que si la semaine a au moins un jour noté. |
| 6 | La recherche d'aliments classe par longueur du nom : « poulet » donne le poulet au beurre et le Général Tao d'abord, la poitrine en 10e; « lait » donne des laitues avant les laits courants; « pomme » donne les frites d'abord. | Corrigé : les aliments de tous les jours (liste de Dom) d'abord, puis le mot entier. Reste : classer selon ce que les membres notent vraiment, quand il y aura des données (« lait » donne encore le lait écrémé et le lait de poule avant le lait 2 %). |
| 7 | La première fenêtre « Ajouter un aliment » est vide pour un membre sans aliments récents. | Corrigé : « Pour commencer », huit aliments courants selon le repas, tirés de la liste de Dom; ils disparaissent dès qu'un aliment est noté. |
| 8 | Progrès, au jour 1 : « 0 / 7 jours notés » et « 0 / 28 habitudes », en comptant les six jours d'avant l'inscription. | Corrigé : pendant la première semaine, le bilan compte depuis l'arrivée du membre (« Bilan de ta première journée », « 0 / 1 »); les jours d'avant restent affichés, hors du compte. |

Ce qui tient bien : de l'inscription au premier badge, aucune requête en erreur, aucune erreur de script, aucun
débordement horizontal sur les 16 pages ouvertes; les fonctions verrouillées nomment ce qu'on voulait et y
ramènent après le paiement.

## 2. À faire par Yan (dans l'ordre, étape par étape)

1. [x] Railway, service de l'API : `Stripe__SecretKey`. Fait le 7 décembre.
2. [x] Tests Stripe en bac à sable : abonnement, annulation par le portail, remboursement de 1 $ dans la fiche du membre, avis Stripe reçus. Faits automatiquement par Claude le 31 décembre (B-82).
3. [ ] Clé publique `pk_test_…` : en place dans Railway depuis le 30 décembre; une commande et un abonnement annuel payés dans le bac à sable. Caisse maison essayée automatiquement (B-82) : Premium (durée, carte refusée, payé), boutique sans compte et dans l'app. Reste un seul passage à la main sur ton téléphone, sur le vrai site, avec la carte 4242.
   - 3b. [ ] Stripe › Réglages › Domaines des moyens de paiement : ajouter `iamnutrition.netlify.app` (puis le vrai domaine). Sans ça, Apple Pay et Google Pay ne s'affichent pas à la caisse maison.
   - 3c. [ ] Stripe › Réglages › Moyens de paiement : décider si Klarna, Affirm et Link restent offerts (ils apparaissent en onglets à côté de la carte).
   - 3d. [x] Fait automatiquement (B-82). Passer une commande d'essai à la boutique (bac à sable), puis ouvrir Admin › Commandes : vérifier les articles, l'adresse de livraison, « Marquer expédiée », et « Expédiée » dans Mes commandes. Regarder aussi la page « Merci » (récapitulatif).
4. [x] Fait automatiquement (B-82). Achat en 1 clic : l'essayer (bouton « carte et adresse de test », puis une carte refusée) une fois les prix inscrits dans Admin › Boutique. Regarder aussi « Mes commandes ».
4b. [x] GitHub › Settings › Secrets and variables › Actions : ajouter `STRIPE_SANDBOX_KEY` (la clé secrète **de test**, `sk_test_…`). Les 6 essais de `StripeSandboxTests` passent alors dans le vrai bac à sable à chaque PR; sans elle, ils sont sautés.
5. [ ] Stripe, tableau de bord : activer les relances intelligentes et les courriels de paiement échoué (Billing › Revenue recovery).
5b. [ ] Admin › Forfaits : allumer les invitations à Premium quand la caisse aura été essayée.
6. [ ] Admin › Ristournes : fixer les deux taux (abonnements, boutique). À 0 par défaut : rien n'est crédité d'ici là.
7. [x] Railway : `MealPhoto__Provider=Anthropic` et `MealPhoto__ApiKey`. Fait le 30 décembre; une vraie photo de repas a été analysée.
8. [ ] Faire relire l'avis légal, les conditions et la politique de confidentialité par un avocat avant le lancement (réponse 7). Aussi : le consentement tacite aux relances, le texte des courriels, le paragraphe sur les témoins.
9. [x] Nouvel accueil vu et fusionné (PR #122, 7 décembre).
10. [ ] Admin › Boutique : inscrire les prix, les formats et les photos des produits. La page Boutique affiche « Prix à venir » et « Photo à venir » d'ici là.
    - 10b. [ ] Au même endroit, plus bas : la fiche de chaque produit (description, puis ingrédients, mode d'emploi et mises en garde recopiés de l'étiquette), et cocher « Afficher la fiche sur le site ».
    - 10c. [ ] Admin › Témoignages : de vrais témoignages, avec l'accord écrit de chaque personne.
11. [ ] Regarder le site refait sur ordinateur et téléphone (accueil, Fonctionnalités, Tarifs, Professionnels, À propos, Boutique, calculateur, inscription, connexion, pages légales) et noter ce qui cloche.
12. [ ] Fournir le nom légal de l'entreprise, le courriel de contact, le téléphone, la politique de remboursement, le délai de livraison et les retours, le nom du responsable de la protection des renseignements personnels et l'adresse postale (`web/src/lib/site.ts`). D'ici là, les conditions et la politique de confidentialité affichent « Version préliminaire » et des champs surlignés, visibles du public.
13. [ ] Révoquer la clé Gemini qui a servi aux essais d'images.
14. [ ] Quand la compagnie aura sa carte de crédit : Railway › forfait **Pro** (20 $ US par mois, utilisation comprise), payé par la compagnie. Dire ensuite à Claude « Pro est actif ». Accord de Yan pour la suite (31 décembre) :
    - 14b. [ ] Claude : sauvegarde de la base, puis sauvegardes automatiques chaque jour. Aujourd'hui, aucune n'est prévue; la seule date du 12 décembre.
    - 14c. [ ] Claude : déménager la base et l'API de l'ouest (`us-west2`) à l'est des États-Unis, plus près du Québec, avec une courte interruption. Corriger ensuite `docs/efvp.md` et `docs/specs/plan-projet.md`. À faire avant le lancement.

### Avant les vrais paiements (Stripe en mode réel)
- [ ] **Claude, avant de changer la clé** : repartir à neuf pour les membres qui ont ouvert un paiement en bac à sable. Leur numéro de client Stripe n'existe pas en mode réel : leur paiement serait refusé, et un abonnement d'essai garderait Premium jusqu'à sa date de fin. Les lignes se reconnaissent (`Subscriptions.LiveMode = false`, B-22). Les ventes du bac à sable, elles, ne se mêlent déjà plus aux vraies.
- [ ] Admin › Boutique : « Retirer les prix d'essai », puis inscrire les vrais prix et la vraie livraison. Les prix d'essai finissent tous par 97 cents.
- [ ] Activer le compte Stripe : nom légal de l'entreprise, adresse, compte bancaire.
- [ ] Refaire en mode réel : produit, 3 prix, webhook, portail; remplacer les variables Railway, la clé secrète et la clé publique (les deux clés du même genre).
- [ ] Taxes : inscription TPS/TVQ, « taxes en sus » sur les prix, catégorie fiscale du produit, puis `Stripe__AutomaticTax=true`. Retester ensuite la caisse maison (lignes TPS et TVQ, adresse de facturation de l'abonnement).
- [ ] Remplacer l'adresse Netlify par le domaine dans le portail client (retour, confidentialité, conditions) et le webhook si l'API change d'adresse.

## 3. En attente de Yan et Dom

Réponses de Dom du 3 décembre 2026 :
1. Calories d'entraînement ajoutées aux cibles du jour : **oui**. À préciser : au complet ou en partie (combien), et comment éviter de compter deux fois la routine déjà dans le profil. (Question envoyée le 7 décembre.)
2. Vitamines et minéraux : **Premium au minimum**. Fait (PR #118).
3. Le bilan de santé change les conseils : **« oui, plus bilan »**. À préciser : ce que « plus bilan » veut dire, et les règles pour chaque cas (diabète, cœur, etc.). (Question envoyée le 7 décembre.)
4. Sans plan d'entraînement : **30 minutes, de marche idéalement**. Fait (PR #118).
5. Programmes d'exercice d'exemple : **il corrige les 3 exemples et fournit les siens** (Admin › Entraînement, rôle « Contenu »).
6. Programme de départ gratuit en nutrition : **un plan d'une journée**. À préciser : un par objectif ou un seul pour tous, et où le membre gratuit le trouve (les plans de repas sont Premium aujourd'hui).
7. Avis légal relu par un avocat : **non, à faire**.
8. Tableau carence → produit : **à faire ensemble à la rencontre**; prix des produits.

Autres questions ouvertes :
- [ ] Taux de ristourne des pros : sur les abonnements, sur la boutique, ou les deux? (les deux sont prêts, chacun avec son taux)
- [ ] Liste exacte des fonctions par forfait (Gratuit / Premium / Pro) et prix des ajouts (Plans 5 $, Recettes 10 $ à confirmer).
- [ ] App iPhone et Android en plus du site (B-53) : oui ou non, quand, et quelle compagnie la publie?
- [ ] Sens de « entrer données partielles ».
- [ ] Tarif des publicités commanditées et facturation des annonceurs.
- [ ] Retirer complètement « Que cuisiner ? » ainsi que l'API et les données du frigo?
- [ ] Le membre qui utilise un code promo reçoit-il un rabais? (pas prévu pour l'instant)
- [ ] Rythme personnalisé : le calculateur du site permet de choisir un rythme (perte ou prise plus ou moins rapide), mais le profil du membre garde toujours le rythme recommandé, donc la cible peut changer après l'inscription. Le profil doit-il garder le rythme choisi? (Constat de ChatGPT, PR #136; règle à valider par Dom.)
- [ ] Case « enceinte, allaitement ou condition médicale » à la première étape du profil : la personne a un compte mais ne peut pas aller plus loin. Voulu pour des raisons légales; lui laisser le journal sans cibles, ou la diriger vers un pro de la plateforme?
- [ ] Les trois programmes d'entraînement d'exemple affichent « Programme exemple, à valider par Dom avant le lancement » aux membres. À retirer quand Dom les aura corrigés (réponse 5). Le programme gratuit « Départ · 2 semaines » serait alors la bonne offre du jour 1.
- [ ] Suivi des séances par un pro : les seuils de « À regarder » (2 fois de suite, 4 séances sans progrès sur 2 semaines, 2 jours manqués) et les pas proposés (5 lb ou 2,5 kg, environ 10 % de moins si c'est trop dur) sont de Claude. Dom est-il d'accord?
- [ ] Programme « Départ · 2 semaines » : le résumé dit « sans matériel », mais une séance demande un élastique (Rowing à l'élastique). La fiche du programme montre maintenant les deux. Dom change l'exercice ou le résumé (Admin › Entraînement).
- [ ] Images des exercices : générées par IA. Dom doit vérifier que chaque posture est la bonne avant le lancement (Entraînement › Exercices). Toutes se voient dans Admin › Entraînement › Exercices, où il peut les remplacer lui-même.
- [ ] Aliments proposés à un premier ajout (« Pour commencer », huit par repas) : choisis par Claude dans la liste des aliments de tous les jours de Dom. À faire valider par Dom (`FoodSearchRanking.Starters`).
- [ ] Guide sur les protéines : Dom peut-il dire en une phrase pourquoi la méthode vise 1,2 à 1,8 g par kilo, alors que l'apport recommandé par Santé Canada est de 0,8? La page montre les deux chiffres, sans raison donnée.
- [ ] Erreur dans la liste d'aliments : « Gruyère » donne 207 kcal pour 5 g, soit 10 fois trop. Les calories correspondent à 50 g. Dom confirme? Correction en une minute dans Admin › Aliments (portion : 50). C'est la seule valeur impossible trouvée sur 3 266 aliments (vérifié le 28 décembre).
- [ ] 267 aliments de la liste de Dom n'ont pas de sodium : laissés vides plutôt que devinés. Le bilan de la semaine peut donc sous-estimer le sel. Dom a-t-il ces valeurs?
- [ ] Classement de deux aliments à valider par Dom : l'avocat est dans les glucides, les frites dans les lipides.
- [ ] Site public : les moments des suppléments dans la carte « Complète » de l'accueil (Protéine « après la séance », GREENS « au déjeuner », marqués « exemple »), et les textes des quatre moments de la journée.
- [ ] Photo du héro (aussi sur l'inscription, la connexion et l'image de partage) : l'homme a un physique de modèle; à régénérer si on veut quelqu'un de plus ordinaire.
- [ ] Fiche détaillée par produit : la page est prête, il manque un texte par produit, validé, sans allégation santé (section 2, étape 10b).

## 4. Référence : ce qui est branché, et ce qui dort

### Stripe : bac à sable, branché le 7 décembre 2026
Compte « IAM nutrition sandbox » (`acct_1Ujey1BMJMjRnKuv`), mode test seulement. Aucun de ces identifiants n'est un secret.
- Produit « I AM NUTRITION Premium » : `prod_VlaDo7lILcYb7J`.
- Prix en CAD : 9,99 $ par mois `price_1Uk34cBMJMjRnKuvdNssudlc`; 49,99 $ aux 6 mois `price_1Uk34pBMJMjRnKuvr2ty136X`; 79,99 $ par an `price_1Uk34wBMJMjRnKuvuuFcb4Ed`. Taxes : `tax_behavior` non précisé (le site dit « taxes en sus »; à fixer avant d'activer Stripe Tax, ne se change qu'une fois).
- Webhook `we_1Uk36IBMJMjRnKuvmIiXvxZT` vers `https://iamnutrition-production.up.railway.app/api/billing/webhook`, version d'API `2026-09-30.endive` (celle de Stripe.net 53), 12 événements : `checkout.session.completed`, `checkout.session.expired`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`, `refund.updated`, `refund.failed`, `customer.subscription.created/updated/deleted/paused/resumed`.
- Portail client `bpc_1Uk3LXBMJMjRnKuvSAqThH6K` : annulation à la fin de la période (avec raison), carte, factures, changement entre les 3 prix avec prorata.
- Railway, service de l'API : `Stripe__SecretKey`, `Stripe__WebhookSecret`, `Stripe__Prices__Monthly`, `Stripe__Prices__SixMonths`, `Stripe__Prices__Yearly`, `Stripe__AutomaticTax=false`.
- Clé publique (`pk_test_…`) pour la caisse maison : Netlify `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (puis redéployer) ou Railway `Stripe__PublishableKey`. Sans elle, le paiement passe par la page hébergée par Stripe.
- **Pas encore vérifié avec le vrai Stripe** : les boutons « carte de test » (PR #120), la caisse maison dans un navigateur (PR #128; seule la création des sessions en mode `elements` a été validée dans le bac à sable) et la lecture des commandes (PR #131, testée avec une passerelle simulée).

### Caisse maison (PR #128)
Maquette validée par Yan : https://claude.ai/artifact/ExEnkvUVDPYUVeEJP6d4df
- Pages : `/app/abonnement/paiement`, `/app/produits/caisse`, `/boutique/caisse`. Barre du haut minimale (logo, « Paiement sécurisé », aide), sans le menu de l'app ni celui du site.
- Premium : la durée se choisit sur la page (12 mois présélectionné, économie affichée); le total, les taxes et la date de renouvellement viennent de la session Stripe.
- Boutique : paiement express en premier, courriel (visiteurs seulement), adresse de livraison, carte; résumé avec la barre de livraison gratuite. Sans compte obligatoire.
- Téléphone : résumé replié en haut avec le total, bouton « Payer » collé au bas.
- Technique : sessions Checkout en mode `elements` (`elements: true` aux routes `/api/billing/checkout` et `/api/shop/checkout`), Stripe.js `initCheckoutElementsSdk`. L'ancien mode (`embedded`) reste accepté par l'API.
- Choix : pas de champ de code promo; pas de numéro de téléphone demandé (à remettre si le transporteur l'exige); délai de livraison non affiché tant qu'il n'est pas confirmé.
- Taxes : rien n'est perçu tant que `Stripe__AutomaticTax=false`; la caisse affiche alors le prix sans ligne de taxe.
- L'adresse de livraison se complète pendant la frappe (service de Google, par Stripe) : à mentionner dans la politique de confidentialité.

### En veille : à activer par des variables seulement
Décision de Yan : Resend ne sera activé que lorsque le domaine sera en place et que tout le reste sera fait.

**Courriels (Resend)** : aujourd'hui aucun courriel ne part en production (ni bienvenue, ni mot de passe oublié, ni invitation de pro).
- Railway : `Email__Provider=resend`, `Email__ApiKey`, `Email__From` (domaine vérifié chez Resend), `Email__ReplyTo` (facultatif).
- Partent alors d'eux-mêmes : bienvenue, mot de passe oublié, invitations et accès pro, confirmation de commande à l'acheteur, bilan du calculateur par courriel.
- `Shop__OrdersEmail` : adresse de l'équipe avertie à chaque commande payée. Sans elle, les commandes restent visibles dans Admin › Commandes.
- `Email__PostalAddress` : nom et adresse postale de l'entreprise, exigés par la loi anti-pourriel au bas des relances (paiement Premium ou commande laissés en route). Sans elle, aucune relance ne part. Relances : membres seulement, une par semaine au plus, coupées dans Compte ou par le lien du courriel (`/desabonnement`).

**Mesure d'audience (GTM)** : Netlify `NEXT_PUBLIC_GTM_ID=GTM-…`, puis redéployer. Le bandeau de consentement apparaît alors; rien n'est mesuré sans accord, et jamais dans l'app, le portail pro ni l'admin. Événements : `sign_up`, `login`, `select_plan`, `calculator_result`, `calculator_email`, `begin_checkout`, `purchase`.

**Connexion avec Google ou Apple** :
- Google Cloud : identifiant client OAuth (origine JavaScript autorisée = l'adresse du site). Railway : `ExternalAuth__Google__ClientId`, `ExternalAuth__Google__ClientSecret`. Netlify : `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
- Apple (compte développeur payant) : Services ID avec le domaine et l'adresse de retour `<site>/connexion`, clé .p8. Railway : `ExternalAuth__Apple__ServicesId`, `__TeamId`, `__KeyId`, `__PrivateKey`. Netlify : `NEXT_PUBLIC_APPLE_SERVICES_ID`.
- Les boutons sont en texte : ajouter les logos officiels de Google et d'Apple avant de les montrer au public.
- Pas vérifié avec les vrais fournisseurs.

Toutes les autres variables de mise en ligne : `docs/todo-mise-en-ligne.md`.
