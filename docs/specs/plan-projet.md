# Plan du projet : ce qui était prévu, ce qui est bâti

Mis à jour le 28 décembre 2026 (tâche B-7). Ce document garde **le plan de départ, ce qu'il est devenu, et pourquoi**.
Il ne répète pas les autres :

| Pour savoir… | Lire |
|---|---|
| ce qu'il reste à faire, et qui le fait | `docs/BACKLOG.md` |
| l'ordre des prochaines étapes | `docs/ROADMAP.md` |
| les prix, le gratuit et le Premium, la boutique, les ristournes | `docs/BUSINESS_RULES.md` |
| ce qui a été livré, PR par PR | `docs/CHANGELOG.md` |

## 1. Architecture, telle que bâtie

| Pièce | Aujourd'hui | Différence avec le plan d'octobre |
|---|---|---|
| Site, app, portail pro, admin | Un seul projet Next.js 15 sur Netlify : `/`, `/app`, `/pro`, `/admin`. App installable (PWA). | L'admin est dans l'app, pas dans un outil à part. |
| API | ASP.NET Core 8 sur Railway. Le navigateur passe toujours par `/api` sur notre domaine. | Aucune |
| Base de données | Postgres sur Railway, migrations EF Core appliquées au démarrage. | Aucune |
| Photos téléversées | Dans Postgres, servies par `/api/images/{id}`. Les photos de repas envoyées à l'analyse ne sont jamais gardées. | Pas de Cloudflare R2; à revoir si les photos deviennent nombreuses. |
| Connexion | ASP.NET Core Identity, cookie `httpOnly` de 30 jours. Rôles : pro, contenu, admin. | Pas de JWT. Rôle « contenu » ajouté pour Dom. |
| Paiements | Stripe, caisse maison (Checkout en mode Elements), portail client, webhook. Bac à sable. | La caisse devait être la page de Stripe. |
| Courriels | Resend, bâti mais éteint. | En attente du domaine. |
| Rappels | Notifications web, sans fournisseur externe. | Aucune |
| Intelligence artificielle | Anthropic (photo du repas, étiquette, phrase, idées de recettes). L'IA nomme les aliments et les quantités; les valeurs nutritives viennent de notre base. | Aucune |
| Sauvegardes | Volume Railway, plus une copie chiffrée chaque nuit sur GitHub, restaurée pour vérification. | Pas de copie sur R2. |
| Région | À confirmer : `docs/efvp.md` dit l'est des États-Unis, Railway affiche `us-west2`. | Voir `docs/BACKLOG.md`, section 3. |

## 2. Les sections du croquis de départ

| Section | État | Détail |
|---|---|---|
| Suivi alimentaire | Bâti | Recherche, code-barres, photo et phrase (Premium), copie d'un repas, favoris |
| Plans personnalisés, liste d'épicerie | Bâti | Moteur de Dom, plans types, « Remplacer » un aliment |
| Habitudes et motivation | Bâti | Habitudes du jour, eau, série avec une journée pardonnée par semaine, badges, « Ta semaine » |
| Progrès et analyse | Bâti | Poids, bilan de la semaine, sodium, indice glycémique, vitamines et minéraux (Premium) |
| Entraînement | Bâti | Ajouté le 1er décembre : exercices, plans, programmes, activité du jour |
| Boutique | Bâti | Site et app, achat en un clic, fiches produit prêtes à remplir |
| Recettes | Bâti | Publiées par l'équipe, celles du membre, idées à partir du frigo (Premium) |
| Portail des professionnels | Bâti | Clients avec consentement, plans, PDF, code promo et ristournes |
| Rappels | Bâti, en partie | Sur iPhone, seulement si l'app est installée. Courriels éteints. |
| Mode hors ligne | Bâti, en partie | Aujourd'hui et le Journal s'ouvrent sans réseau; un repas noté part au retour du réseau. Pas l'eau, les habitudes, la pesée ni les plans. |
| Coach par intelligence artificielle | Proposé, pas codé | `docs/specs/coach-ia-proposition.md` |
| Montres et applis (Garmin, Fitbit, Strava, Oura) | Pas commencé | Apple Santé est inaccessible depuis le web. |
| Communauté | Pas commencé | Demande de la modération et un signalement. |

## 3. Les aliments et leurs sources

- **1 107 aliments de Dom**, tirés du Fichier canadien sur les éléments nutritifs. Santé Canada est la source des valeurs.
- **2 159 aliments de restaurant, collations et boissons** (données de l'USDA, fournies par Pat, naturopathe), noms revus
  en français d'ici, vraies portions.
- **Produits scannés** : Open Food Facts.
- **Vitamines et minéraux** : 13 nutriments, comparés aux apports de référence de Santé Canada selon le sexe et l'âge. La
  base de Pat comble les trous; ses fiches donnent le rôle et les sources.
- **Indice glycémique** : guide de Pat, sur 411 aliments.
- **Photos des aliments** : 572 images générées avec Google Gemini, environ 72 $ en tout.

## 4. Décisions à ne pas rouvrir sans raison

| Décision | Qui, quand |
|---|---|
| Web seulement, pas d'app native | Yan, 21 octobre |
| Santé Canada est la source des valeurs nutritives | Yan, 21 octobre |
| Apports recommandés en vitamines et minéraux : Santé Canada, pas les fiches de Pat | Yan, 25 novembre |
| Style de l'app : fusion des maquettes A et B, allure d'app payante | Yan, 25 novembre |
| Photos des aliments générées en lot, sans filigrane | Yan, 25 et 26 novembre |
| L'administration vit dans l'app; Stripe reste l'outil de facturation | Yan, 26 novembre |
| Mode hors ligne : une petite partie du journal reste sur l'appareil, dite dans la politique de confidentialité | Yan, 26 novembre |
| Trois volets : « Mange. Bouge. Complète. Un seul plan. » | Yan, à la rencontre avec Dom, 1er décembre |
| Déficit de 15 % (10 à 20 %), surplus de 10 % (5 à 15 %) | Document de Dom, 21 octobre |
| Seulement de vrais témoignages | Dès le départ |

## 5. Idées notées, pas décidées

Rien ici n'est une tâche. Une idée retenue devient une ligne dans `docs/BACKLOG.md`.

- Pages publiques pour les recettes, trouvables dans Google.
- Mode hors ligne pour l'eau, les habitudes et la pesée.
- Photo du reçu d'épicerie qui remplit le frigo.
- Frigo : lien avec le plan, dates par défaut. Yan n'était pas convaincu en novembre, et le retrait de « Que cuisiner ? » est
  une question ouverte.
- Qualité des protéines et dix meilleures sources : Dom doit d'abord choisir l'indice.
- Dans les plans, une case à part pour le gras de cuisson et les boissons.
- Lien avec un logiciel de coach externe : besoin à préciser.
- Compte de facturation Google propre à I AM NUTRITION (celui des photos est partagé avec d'autres projets).
