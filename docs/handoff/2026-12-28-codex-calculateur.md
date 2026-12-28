# Continuité entre l’accueil, le calculateur et le profil
From: Codex · Date: 2026-12-28 · Related: PR #136, PR #135

## State

- La PR #136 propose une correction du parcours public, en attente de validation par Yan. Elle conserve le choix explicite, évite un calcul prématuré sur mobile et clarifie les proportions de référence.
- La PR #135 de Claude propose déjà la mémoire commune. Aucune deuxième version des règles, du design ou de la feuille de route dans le diff final de #136.
- Yan demande, pour chaque intervention sur ce projet, des captures pour inspecter les changements, une marche à suivre pour les tester et un message prêt à coller dans Claude. Les captures utilisent des exemples fictifs et restent hors du dépôt.

## Not verified

Les captures locales utilisent les composants isolés et le moteur de secours. La reprise du profil a été simulée sans création de compte. L’audit B-3 plus large proposé dans #135 reste ouvert.

## Open

- Claude, pour B-1, tenir compte du message de l’étape 4 de Onboarding.tsx dans cette branche. Le profil utilise encore le rythme recommandé.
- Yan et Dominic, décider séparément si le profil devrait permettre de garder un rythme personnalisé.

## Watch out

La sélection d’un objectif est conservée dans le brouillon de l’onglet lors de la navigation. L’exemple qui défile ne doit jamais écrire dans ce brouillon. Sur mobile, garder deux clés React distinctes pour Suivant et Calculer afin d’éviter une soumission avant l’étape 3.
