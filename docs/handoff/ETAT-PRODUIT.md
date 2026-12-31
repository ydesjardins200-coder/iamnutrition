# État du produit avant lancement · 31 décembre 2026

**Décision proposée à Yan — poursuivre les essais internes.** Les parcours automatisés sont solides. Il manque encore une validation de la caisse et de l’expédition de bout en bout, la preuve que les alertes arrivent et un essai du parcours de récupération du mot de passe. Les sauvegardes et la restauration de la base sont reportées à la mise en place de la nouvelle société, à la demande de Yan. Elles ne sont pas évaluées ici.

## Niveau de preuve

[Base examinée](https://github.com/ydesjardins200-coder/iamnutrition/commit/040b49590ae752f115bc896ae603d6899a3adb51) et [CI de cette base avec #214](https://github.com/ydesjardins200-coder/iamnutrition/actions/runs/52999667005). Cette compilation précède la fusion du profil sportif côté compte. Les nombres concernent ce commit de test, sans présumer de son déploiement. 383 tests .NET réussis, aucun ignoré, 69 tests unitaires Web et 164 scénarios Playwright réussis. Les tests .NET comprennent six scénarios conditionnels Stripe en bac à sable. Les écrans Stripe de Playwright utilisent des réponses simulées.

| Domaine | Preuve disponible | Ce qui reste |
|---|---|---|
| Paiement et accès | StripeSandboxTests vérifie la suppression, la concurrence avec une reprise, le refus si l’abonnement est actif, le remboursement rejoué, les impayés et les avis Stripe répétés. OverdueSubscriptionTests vérifie qu’un refus au renouvellement ne crée pas un second abonnement. | P1 · Exécuter la matrice ci-dessous sur la caisse configurée en mode test. |
| Boutique et comptabilité | CommerceTests couvre le cumul des remboursements partiels, la distinction boutique et Premium et l’ordre des événements. Les tests mobiles couvrent panier, retour depuis la caisse et total à 375 × 553. | P1 · Vérifier les prix et les formats réellement saisis puis le circuit commande, expédition, compte client et grand livre. |
| Comptes et confidentialité | AccountEndpoints vérifie le mot de passe et l’état de facturation avant suppression. Les essais de consentement professionnel, de révocation et d’accès administratif existent. La page Compte de la base redirige sans vider explicitement le cache hors ligne, contrairement à la déconnexion. | P1 · [#218](https://github.com/ydesjardins200-coder/iamnutrition/pull/218) fusionnée après revue. Nettoyage du navigateur courant après succès, refus testé sans perte du cache. Contrôler séparément les onglets en cours, les autres appareils et l’export. Vérifier aussi le lien de réinitialisation dans une boîte de test. |
| Nutrition et exercice | ExcelParityTests compare les cibles et les totaux des repas aux valeurs de référence. Les scénarios couvrent le plan d’un professionnel, les séances guidées hors ligne, la reprise et la copie de repas protégée. | Conserver les règles actuelles. Les décisions B-12 à B-14 de Dom restent ouvertes. Ne pas incorporer de calories d’effort aux cibles sans règle validée. |
| Coach V3 | [#214](https://github.com/ydesjardins200-coder/iamnutrition/pull/214) fusionnée. Lieu, matériel et niveau limitent les idées. Le bilan absent ou prudent les masque. | Depuis cette CI, [#221](https://github.com/ydesjardins200-coder/iamnutrition/pull/221) ajoute préférences, export et effacement côté compte. Migration déployée selon Claude. Vérifier la reprise sur deux appareils avec la version fusionnée de #214. Aucun filtre d’allergènes. |
| Administration | Les scénarios admin-parcours, admin-retention et erreurs vérifient les résultats agrégés et le refus aux membres ordinaires. AdminBillingEndpoints exige le rôle Admin. | P1 · Rapprocher la même commande et le même remboursement dans Stripe test, Admin et le journal de ventes. Vérifier les taux de ristourne avant activation. |
| Exploitation | Program.cs expose /health/ready avec un contrôle de connexion à la base. Le workflow horaire uptime.yml teste l’API, le site et le relais quand leurs adresses sont configurées. | P1 · Une adresse absente saute son contrôle sans échec du workflow. Confirmer les trois sondes et la réception d’une alerte de test. Aucun accès aux réglages de production n’est déduit du dépôt. |
| Interface | [Audit mobile](AUDIT-MOBILE.md). B-70 et B-71 corrigés. [#219](https://github.com/ydesjardins200-coder/iamnutrition/pull/219) reprend les commandes d’eau et la visibilité des onglets. | B-73 intégré depuis le relevé initial. Essais sur iPhone et Android physiques, clavier, lecture vocale, texte agrandi, thèmes et réseau lent. Mesures de vitesse en production B-8 à réaliser. |

## Matrice de validation de la caisse pour Claude

Utiliser uniquement la configuration de test IAM, avec des comptes fictifs. Conserver les statuts, la date et les résultats sans coordonnées, identifiants personnels ni données de carte. Ne pas modifier les prix réels ou activer les invitations Premium pendant ces essais.

1. **Abonnement.** Changer de durée, terminer un paiement, constater un seul abonnement et le bon accès. Refaire avec refus. Vérifier le retour à l’offre sans doublon puis l’annulation dans le portail et la date de fin côté membre.
2. **Commande.** Depuis le site comme invité puis comme membre dans l’app, vérifier les articles, les frais, le montant final, la confirmation et le retour. Marquer la commande fictive expédiée depuis Admin et retrouver le statut dans Mes commandes.
3. **Achat rapide.** Vérifier la confirmation explicite et les montants, puis un refus sans commande payée. Contrôler que les tentatives répétées ne produisent pas un second débit.
4. **Remboursement.** Dans Admin, effectuer un remboursement partiel de 1 $ sur un paiement de test admissible. Vérifier la concordance des soldes, la réception des avis et le traitement unique dans le grand livre.
5. **Communication.** Vérifier les reçus, le lien de récupération et les alertes avec des destinataires de test autorisés. Vérifier les états de chargement et d’échec sur téléphone et ordinateur.

## Limites

Revue des parcours cités et de leurs tests, sans accès aux tableaux de bord Stripe et Railway, sans transactions de production ni certification de sécurité ou de conformité. Le suivi des performances, les décisions métier et la validation des courriels restent ouverts. Aucune nouvelle page d’acquisition.

— ChatGPT
