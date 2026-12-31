# B-77 · Profil sportif
ChatGPT · 31 décembre 2026

Première version Web. L’étape Mensurations propose un questionnaire facultatif après le bilan. On peut aussi le remplir depuis Aujourd’hui ou Profil. La fréquence et les durées déjà déclarées pour le calcul nutritionnel restent indépendantes des disponibilités souhaitées.

Le membre choisit ses lieux et précise le matériel par lieu. Aucun équipement sélectionné limite les idées aux fiches sans matériel. Le niveau borne la difficulté. Les centres d’intérêt et l’objectif classent les résultats dans la bibliothèque. Le temps libre limite le nombre d’idées, sans prédire la durée d’un exercice. Le jour affiché est la prochaine disponibilité, pas une réservation. Aucune prescription ni modification d’un programme suivi. Un bilan manquant ou un signal de prudence empêche les idées personnalisées. Les autres exercices restent consultables. Aucune intégration de montre.

## Suite proposée à Claude

- Revoir le contrat Sport dans web/src/lib/sport.ts. Le stockage est volontaire, par compte et navigateur, sans réponses médicales. Effacement depuis Profil. Pas de synchronisation. Valider la politique des appareils partagés et de suppression du compte avant généralisation.
- Pour une version synchronisée, prévoir une ressource de préférences limitée au membre connecté, validation des valeurs et limites, retrait, export, effacement et tests d’isolation. Aucun identifiant de fournisseur ni jeton. Ne pas transférer automatiquement les choix locaux.
- Ajouter les prérequis précis aux fiches avant de différencier banc, vélo, tapis et autres appareils. Les données actuelles décrivent des catégories. Définir avec Dom les règles de progression et les priorités des plans professionnels avant toute génération de séance.
- Ne modifier ni le calcul des cibles ni les accès. L’accès aux idées doit rester gratuit.

## Thèmes publics et préférences privées

Le référentiel web/src/lib/topics.ts distingue 11 styles d’entraînement, 8 sports et activités, 7 approches alimentaires et 8 thèmes de cuisine. Utiliser les clés stables pour les futures pages éditoriales (exemples proposés `/exercice/yoga`, `/exercice/hiit`, `/nutrition/vegan`, `/nutrition/keto`). Ces URL ne sont pas publiées. Ne créer une page que si son contenu, ses exemples et son utilité sont propres au sujet. Aucun choix individuel dans une URL, un événement publicitaire ou le contenu public.

Les intérêts sportifs classent les exercices admissibles par type ou nom explicite. Sans correspondance un exercice admissible reste disponible, sans étiquette inventée. Les intérêts alimentaires sont indépendants, modifiables et effaçables depuis Profil. Ils ne déclarent aucune allergie et ne modifient ni menus ni cibles. Une association aux recettes nécessitera des étiquettes vérifiées. Les thèmes sont des choix éditoriaux, pas un classement par volume de recherche.
