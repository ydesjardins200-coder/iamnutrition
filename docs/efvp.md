# Évaluation des facteurs relatifs à la vie privée (ÉFVP) : brouillon

> Brouillon technique préparé à partir du code (octobre 2026), à faire valider par un conseiller juridique avant le lancement.
> Loi 25 : une ÉFVP est requise notamment avant de communiquer des renseignements personnels à l'extérieur du Québec (art. 17) et pour tout projet de système d'information touchant des renseignements personnels (art. 3.3).

## 1. Renseignements recueillis

| Catégorie | Exemples | Sensibilité | Fin |
| --- | --- | --- | --- |
| Compte | courriel, mot de passe (haché), dates | Moyenne | Connexion, sécurité |
| Profil | prénom, nom (facultatif), date de naissance, sexe, taille, poids, niveau d'activité, objectif, exercices | **Élevée (santé)** | Calcul des besoins nutritionnels |
| Suivi | journal alimentaire, pesées, eau et habitudes, plans de repas, plans types suivis | **Élevée (santé)** | Service principal |
| Préférences (facultatif) | lieux et matériel d'entraînement, niveau, objectif, temps et jours disponibles, styles sportifs, styles de cuisine (ex. végane, sans gluten) | Moyenne (peut laisser deviner une condition de santé) | Trier des idées à l'écran. Choix dans des listes fermées, aucun texte libre. Visibles par le membre seul : ni les pros, ni l'admin. Effaçables à tout moment, incluses dans l'export, supprimées avec le compte |
| Dossiers des pros | fiches clients, notes, questionnaires d'évaluation | **Élevée (santé)** | Portail professionnel |
| Liens pro ↔ client | ce que le pro suit (nutrition, exercice), deux consentements séparés et datés (journal, pesées et habitudes; séances d'entraînement, avec le ressenti par exercice et le mot du membre), retrait | Moyenne | Partage consenti |
| Abonnement | identifiants Stripe, statut | Moyenne | Facturation (aucun numéro de carte chez nous) |
| Photos de repas | image envoyée pour analyse | **Élevée** | Reconnaissance des aliments, **jamais conservée chez nous** |
| Notifications | adresse d'abonnement du navigateur, préférences | Faible | Rappels |
| Invitations à Premium | moment proposé (ex. « après trois jours de repas »), jours où la carte a été vue, suivie ou fermée; choix de ne plus en voir | Faible | Ne pas insister auprès du membre, compter les résultats. L'admin voit des totaux seulement. Rien ne va à une plateforme publicitaire. Effacé avec le compte |
| Témoignages (Admin › Témoignages) | nom affiché, précision, texte, date de l'accord | Moyenne | Page d'accueil du site, avec l'accord écrit de la personne (gardé par l'équipe). Accord retiré : le témoignage est supprimé, pas caché. Le nom n'entre pas dans le journal des actions |
| Journaux techniques | erreurs, statuts | Faible | Exploitation (aucune donnée personnelle par règle) |
| Journal des erreurs (Admin › Erreurs) | type d'erreur, page, endroit dans notre code, famille de navigateur, nombre de fois | Faible | Réparer ce qui brise. Envoyé sans la session; aucun compte ni adresse IP conservés; nombres, courriels, adresses et textes entre guillemets retirés avant l'écriture; le message des erreurs de l'API n'est pas gardé. Effacé 90 jours après la dernière fois |

## 2. Où vont les renseignements

| Fournisseur | Rôle | Lieu | Ce qui est transmis | Mesures |
| --- | --- | --- | --- | --- |
| Railway | Hébergement de l'API et de la base | États-Unis (US West, `us-west2`; API et base, lu dans Railway le 31 décembre 2026) | Toutes les données | Chiffrement en transit (TLS); accès par compte admin; sauvegardes |
| Netlify | Hébergement du site, relais `/api` | Mondial (CDN) | Requêtes en transit (rien n'est stocké) | TLS, en-têtes de sécurité, aucun cache des réponses `/api` |
| GitHub | Code, CI, copie de sauvegarde nocturne | États-Unis | Copie **chiffrée** de la base (14 jours) | AES-256, phrase secrète hors GitHub |
| Stripe | Paiements | États-Unis / Irlande | Courriel, abonnement | Pas de carte chez nous; PCI chez Stripe |
| Resend | Courriels transactionnels | États-Unis | Courriel, contenu du message (sans données de santé) | Textes sans données de santé |
| Anthropic (si activé) | Analyse de la photo du repas et de l'étiquette, « Dis-le en une phrase », idées de recettes | États-Unis | La photo, une fois, après consentement explicite; la phrase écrite; la liste d'aliments. Ni nom, ni courriel, ni poids | Consentement aux photos retirable; rien de conservé chez nous; effacé chez Anthropic dans les 30 jours (politique lue le 30 décembre 2026), sans entraînement de modèles |
| Open Food Facts | Recherche par code-barres | France | Le numéro du code-barres seulement | Aucune donnée personnelle |
| Apple, Google, Mozilla, Microsoft | Livraison des notifications | Variable | Texte neutre de la notification | Jamais de données de santé dans le texte |

**Point d'attention principal : l'hébergement des données de santé aux États-Unis (Railway).** Options : (a) maintenir avec cette ÉFVP et une entente écrite avec le fournisseur; (b) migrer vers un hébergeur au Canada. Décision à prendre (voir la todo de mise en ligne).

## 3. Mesures de protection en place

- **Accès** : session par cookie httpOnly, SameSite=Lax, Secure; verrouillage après 8 échecs; limite de débit sur la connexion, l'inscription et les formulaires publics.
- **Cloisonnement** : chaque route vérifie que la donnée appartient à la personne connectée (revue indépendante sans faille trouvée, octobre 2026). Un pro ne voit que ses dossiers; l'accès au journal d'un client lié est coupé dès le retrait du consentement.
- **Rôles** : accordés seulement à un courriel confirmé; nom du pro affiché aux clients fixé par l'admin (jamais un champ public).
- **Consentements** : profil (santé), partage du journal avec un pro, partage des séances avec un pro, photo de repas, notifications; chacun retirable séparément. Accepter l'invitation d'un pro ne partage rien à soi seul.
- **Navigateur** : politique de sécurité du contenu, interdiction d'intégration dans un cadre, caméra et micro limités au site, HSTS. Mode hors-ligne (novembre 2026) : le navigateur garde sur l'appareil le résumé du compte, la dernière journée consultée (aliments notés, cibles), les aliments déjà vus et les ajouts en attente d'envoi; effacés à la déconnexion ou au changement de compte; le poids, les habitudes, les plans et les dossiers des pros n'y sont jamais. Risque résiduel : appareil partagé ou perdu sans verrouillage (mention dans la politique de confidentialité).
- **Journaux** : aucune donnée personnelle (règle du projet).
- **Droits des personnes** : export complet (JSON) et suppression du compte depuis l'app.
- **Continuité** : sauvegardes Railway + copie chiffrée hors Railway, restauration testée chaque nuit; surveillance chaque heure.
- **Incidents** : procédure et registre (`docs/exploitation.md`).

## 4. Risques et décisions ouvertes

| Risque | Gravité | Mesure / décision |
| --- | --- | --- |
| Hébergement hors Québec (santé) | Élevée | Choisir (a) ou (b) ci-dessus; entente avec le fournisseur |
| Compte admin compromis | Élevée | Mot de passe fort et unique; idéalement 2e facteur (à ajouter) |
| Durée de conservation non définie | Moyenne | Proposer : comptes inactifs 24 mois → avis puis suppression; registre des incidents conservé |
| Responsable de la protection des renseignements personnels | Obligatoire | Désigner et publier titre et coordonnées sur le site |
| Politique de confidentialité | Obligatoire | Mettre à jour avec les fournisseurs ci-dessus (Anthropic, Open Food Facts, notifications) |
| Dépendance `postcss` signalée dans Next.js 15 (outil de compilation) | Faible | Correctif dans Next.js 16 : planifier la mise à jour |
