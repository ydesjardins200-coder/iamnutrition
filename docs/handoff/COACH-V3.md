# B-77 · Profil sportif
ChatGPT, puis Claude · 31 décembre 2026

Questionnaire facultatif, ouvert depuis Profil ou Aujourd’hui (où la carte se masque), jamais pendant l’inscription. La fréquence et les durées déjà déclarées pour le calcul nutritionnel restent indépendantes des disponibilités souhaitées.

Le membre choisit ses lieux et précise le matériel par lieu. Le niveau borne la difficulté. Les centres d’intérêt et l’objectif classent les idées dans la bibliothèque. Le temps libre limite leur nombre, sans prédire la durée d’un exercice. Le jour affiché est la prochaine disponibilité, pas une réservation. Aucune prescription ni modification d’un programme suivi. Un bilan manquant ou un signal de prudence empêche les idées personnalisées; les autres exercices restent consultables.

## Corrections de Claude (31 décembre, à la demande de Yan)

- **Gardé avec le compte** (B-79, `/api/preferences`), plus rien dans le navigateur : suit le membre d’un appareil à l’autre, exporté, supprimé avec le compte, invisible pour les pros et l’admin. Ajouté à la politique de confidentialité et à `docs/efvp.md`.
- **Lieux** : la bibliothèque dit « sans matériel » pour la natation, le vélo ou la randonnée. `SETTINGS` dans `web/src/lib/sport.ts` les réserve, par leur nom, aux bons endroits. À remplacer par un champ « lieu » sur la fiche d’exercice (Admin › Entraînement), à remplir par Dom.
- **Intérêts** : seuls ceux auxquels un exercice répond sont offerts. HIIT, circuit, fonctionnel, faible impact, soccer, danse et boxe apparaîtront d’eux-mêmes quand un exercice portera ce nom.
- **Applis et montres** : question retirée. Personne ne lisait la réponse (B-75, B-29).

## Reste à faire

- Préciser les appareils (banc, vélo, tapis) sur les fiches. Définir avec Dom les règles de progression et les priorités des plans professionnels avant toute génération de séance.
- Les intérêts alimentaires ne changent encore rien dans l’app. Une association aux recettes demande des étiquettes vérifiées.
- Ne modifier ni le calcul des cibles ni les accès. L’accès aux idées reste gratuit.

## Thèmes publics et préférences privées

Le référentiel `web/src/lib/topics.ts` distingue 11 styles d’entraînement, 8 sports et activités, 7 approches alimentaires et 8 thèmes de cuisine. Utiliser les clés stables pour les futures pages éditoriales (exemples proposés `/exercice/yoga`, `/exercice/hiit`, `/nutrition/vegan`, `/nutrition/keto`). Ces URL ne sont pas publiées. Ne créer une page que si son contenu, ses exemples et son utilité sont propres au sujet. Aucun choix individuel dans une URL, un événement publicitaire ou le contenu public. Les intérêts alimentaires ne déclarent aucune allergie. Les thèmes sont des choix éditoriaux, pas un classement par volume de recherche.
