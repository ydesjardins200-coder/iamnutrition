# Coach IA : proposition (à présenter à Dom, semaine du 30 novembre 2026)

> Copie du document du projet Claude de Yan, ajoutée au dépôt le 28 décembre 2026 pour que tous les assistants
> puissent la lire.

Statut : proposition, rien de codé. Maquettes : artefact Design « I AM NUTRITION — Coach IA » (https://claude.ai/artifact/8hgvRJkZrNCogd1MTZLJWw), 5 écrans : premier contact et consentement, conversation, bilan de la semaine, « Ce que ton coach sait de toi », fin de l'essai gratuit.

## Ce que c'est
Une page `/app/coach`, ouverte depuis la carte du coach sur Aujourd'hui et depuis le « + ». Le membre écrit ou dicte comme à un ami.
- Il connaît la journée du membre : cibles, journal, tendance de poids, plan suivi.
- Il n'invente aucun chiffre : calories et macros viennent de notre base d'aliments. Le moteur de Dom reste la seule source des cibles; le coach ne les change jamais.
- Il agit : il propose un repas et l'ajoute au journal après confirmation (réutilise « en une phrase »).
- Bilan le dimanche : ce qui a bien été, plus une seule chose à essayer.
- Mémoire visible : le membre voit tout ce qui est retenu et peut l'effacer.

## Coût (API Anthropic, dollars US, prix vérifiés le 27 novembre 2026)
Haiku 5.5 (déjà utilisé pour la photo du repas) : environ 0,001 $ par message.

| Profil | Messages par mois | Coût par mois |
|---|---|---|
| Membre gratuit (5 par semaine) | 22 | 0,02 $ |
| Premium typique | 60 | 0,06 $ |
| Premium au maximum (30 par jour) | 900 | 0,90 $ |
| Bilan du dimanche sur Sonnet 5.5 | 4 | 0,08 $ |

- Sur 9,99 $ par mois : moins de 1 % pour un membre typique, autour de 12 % au pire cas.
- 1 000 membres gratuits actifs : environ 20 $ par mois.
- Sonnet 5.5 partout : environ 15 fois plus cher (7 à 14 $ pour un gros utilisateur). Gardé pour le bilan seulement.
- Limites réglables dans Admin › Forfaits, coût affiché au tableau de bord.
- Hypothèses à confirmer : 5 messages gratuits par semaine, 30 par jour en Premium.
- Source : https://platform.claude.com/docs/en/about-claude/pricing

## Garde-fous
- Pas un professionnel de la santé : écrit au premier écran et sous chaque conversation.
- Signaux d'alerte (trouble alimentaire, grossesse, médicament, maladie, mineur, calories très basses) : il arrête les conseils et dirige vers un professionnel.
- Loi 25 : données de santé envoyées à Anthropic (États-Unis). Consentement explicite avant le premier message; mise à jour de l'EFVP et de la politique de confidentialité.
- Actes réservés au Québec : le plan de traitement nutritionnel d'une maladie est réservé aux diététistes-nutritionnistes. Le coach reste dans la saine alimentation générale. À faire valider.
- Dom garde la main : page admin avec les consignes du coach et des réponses de référence qu'il valide.

## Étapes
1. V1 : conversation avec le contexte du membre, garde-fous, consentement, limites, consignes dans l'admin.
2. V2 : ajout au journal depuis la conversation, recettes, substitutions, mémoire.
3. V3 : bilan du dimanche, puis relais vers le pro du membre.

Rien ne fonctionne en production avant la clé Anthropic; tout peut être construit et testé d'ici là.

## À demander à Dom
- Le ton et les consignes du coach; 10 à 20 questions types avec la réponse qu'il donnerait.
- La liste des signaux d'alerte et la réponse voulue pour chacun.
- Ce que le coach ne doit jamais dire ou recommander.
- Le contenu du bilan du dimanche (quels chiffres, quel genre de suggestion).
