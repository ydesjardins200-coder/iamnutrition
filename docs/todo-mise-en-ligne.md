# Mise en ligne : variables et réglages à faire en un seul jet

Liste unique de tout ce qui reste à configurer hors du code. À cocher au moment de la mise en ligne.
Ne jamais mettre de vraie clé dans ce fichier ni dans le dépôt : les clés vont seulement dans Railway, Netlify ou GitHub.

## 0. Ce qu'il faut avoir en main (le jour J)

| À obtenir | Où | Sert à |
|---|---|---|
| Nom de domaine (ex. iamnutrition.ca) | registraire (ex. Namecheap, OVH) | site, courriels (Resend), `App__WebUrl` |
| Clés Stripe (`sk_live_…`, `whsec_…`, 3 `price_…`) | dashboard.stripe.com | abonnements Premium |
| Clé Resend (`re_…`) + DNS vérifiés | resend.com | bienvenue, mot de passe oublié, demandes pro |
| Clé Anthropic | console.anthropic.com | photo du repas, « en une phrase », « Que cuisiner ? » |
| Nom légal, adresse, courriel de contact, responsable Loi 25 | l'entreprise | pages légales, Loi 25 |
| Politique de remboursement | l'entreprise | pages Tarifs et Conditions |

Rien de tout ça n'empêche de travailler : sans clé, la fonction concernée reste simplement cachée.

## 1. Domaine
- [ ] Acheter le domaine
- [ ] Netlify → Domain management : ajouter le domaine, HTTPS automatique
- [ ] Railway : `App__WebUrl` = `https://<domaine>` (CORS et retours Stripe)
- [ ] Stripe, Resend, Google : remplacer l'adresse Netlify par le domaine partout

## 2. Stripe (bac à sable d'abord, puis live)
- [ ] Créer un compte Stripe au nom de I AM NUTRITION (dashboard.stripe.com/register), séparé des autres entreprises. Le bac à sable (sandbox) fonctionne tout de suite, sans activer le compte; l'activation (entreprise, compte bancaire) n'est requise que pour les vrais paiements
- [ ] Produit « I AM NUTRITION Premium », 3 prix récurrents en CAD : 9,99 $ / mois, 49,99 $ / 6 mois (intervalle personnalisé), 79,99 $ / an
- [ ] Webhook vers `https://<api>/api/billing/webhook`, événements :
  `checkout.session.completed`, `checkout.session.expired`, `invoice.paid`, `charge.refunded`, `refund.updated`, `refund.failed`, `customer.subscription.created`, `customer.subscription.updated`,
  `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`
  (`invoice.paid` et `checkout.session.completed` servent aussi aux ristournes des pros et aux commandes de la boutique; les trois sur les remboursements retirent la ristourne)
- [ ] Portail client : annulation, carte, factures, changement de forfait entre les 3 prix
- [ ] Plus tard : inscription TPS/TVQ, Stripe Tax, puis `Stripe__AutomaticTax=true`

| Variable Railway | Valeur |
|---|---|
| `Stripe__SecretKey` | `sk_test_…` (puis `sk_live_…`) |
| `Stripe__WebhookSecret` | `whsec_…` |
| `Stripe__Prices__Monthly` | `price_…` (9,99 $) |
| `Stripe__Prices__SixMonths` | `price_…` (49,99 $) |
| `Stripe__Prices__Yearly` | `price_…` (79,99 $) |
| `Stripe__AutomaticTax` | `false` |

Paiement dans l'app, sans redirection (page de paiement de Stripe intégrée à nos pages) : il faut la clé **publique** (`pk_…`, pas un secret), à un seul des deux endroits :
- [ ] Netlify : `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (puis redéployer le site), **ou** Railway : `Stripe__PublishableKey`
- [ ] Elle doit être du même genre que la clé secrète (`pk_test_` avec `sk_test_`, `pk_live_` avec `sk_live_`) : sinon l'app revient à la page hébergée par Stripe
- [ ] Stripe › Réglages › Image de marque : logo, couleur du bouton (vert `#2f7232`) et police, pour que la page de paiement ressemble à l'app
- Sans clé publique, rien ne casse : le paiement passe par la page hébergée par Stripe (redirection)

Pendant les tests (clé `sk_test_`) : l'app affiche des boutons « carte de test » (abonnement en un geste, carte et adresse de test pour la boutique). Ils disparaissent d'eux-mêmes avec une clé réelle.

Boutique de suppléments : plus de variables Railway. Tout se règle dans l'app, **Admin › Boutique** :
- [ ] le prix de chaque produit (vide = « Prix à venir », pas achetable), son format et sa photo (pot sur fond transparent)
- [ ] les frais de livraison (vide = boutique fermée) et le montant pour la livraison gratuite
- [ ] retirer de la vente les produits pas prêts

## 3. Courriels (Resend) : demande le domaine
Le code est prêt (bienvenue, mot de passe oublié, confirmation des demandes pro). Sans ces variables, rien n'est envoyé.
- [ ] Compte sur resend.com, domaine d'envoi vérifié (enregistrements DNS SPF/DKIM chez le registraire)
- [ ] Railway : `Email__Provider=resend`, `Email__ApiKey=re_…`, `Email__From=I AM NUTRITION <bonjour@domaine>`, `Email__ReplyTo=` (facultatif)
- [ ] Test : « Mot de passe oublié » sur le site, puis le lien reçu
- [ ] Sans courriel, les adresses ne sont pas confirmées : impossible d'accorder l'accès pro

## 4. IA (Claude) : photo du repas, « Dis-le en une phrase », « Que cuisiner ? »
Sans ces variables, les boutons restent cachés.
- [ ] `MealPhoto__Provider` = `Anthropic`
- [ ] `MealPhoto__ApiKey` = clé de la console Anthropic
- [ ] `MealPhoto__Model` : `claude-haiku-5-5` par défaut
- [ ] Limites par membre par jour : `MealPhoto__DailyLimit` (photos, 20), `MealPhoto__TextDailyLimit` (phrases, 40), `MealPhoto__RecipeDailyLimit` (idées de recettes, 10). Modifiables aussi dans Admin › Forfaits
- [ ] Mettre une limite de dépense mensuelle dans la console Anthropic. Le coût estimé est affiché dans Admin › Tableau de bord
- [x] Politique de confidentialité : l'envoi des photos et des phrases à Anthropic (États-Unis) y est. À faire relire avec le reste par l'avocat

## 5. Google (photos des aliments, déjà générées)
- [ ] Révoquer la clé Gemini utilisée pour générer les photos (Google AI Studio → API keys)
- [ ] Plus tard, si on génère d'autres photos : projet Google sur un compte de facturation à I AM NUTRITION seulement (l'actuel est partagé avec d'autres entreprises)

## 6. Sécurité
- [ ] Même valeur secrète (longue, aléatoire) des deux côtés : Netlify `IAM_PROXY_SECRET` et Railway `RateLimits__ProxySecret` (les limites de débit voient alors le vrai visiteur). Vérifier : `https://<site>/api/meta/rate-key` répond `"proxy"`
- [ ] `Admin__Password` : mot de passe long, puis le changer dans l'app après la première connexion
- [ ] Lire et faire valider `docs/efvp.md` (brouillon d'évaluation des facteurs relatifs à la vie privée)

## 7. Sauvegardes et surveillance (voir docs/exploitation.md)
- [ ] Railway → Postgres → Backups : cocher Daily, Weekly et Monthly. Les photos téléversées dans l'admin sont dans Postgres : elles sont sauvegardées avec le reste
- [ ] Railway → Postgres → Networking : activer l'accès public (TCP Proxy) pour la copie hors Railway
- [ ] GitHub, secrets : `BACKUP_DATABASE_URL` (URL publique Postgres), `BACKUP_PASSPHRASE` (phrase gardée dans un gestionnaire de mots de passe)
- [ ] GitHub, variables : `PROD_WEB_URL`, `PROD_API_URL` (surveillance chaque heure)
- [ ] Lancer une fois « Sauvegarde de la base » et « Surveillance » à la main (onglet Actions)

## 8. Notifications (rappels sur le téléphone)
Sans ces variables, les notifications restent cachées.
- [ ] Connecté avec le compte admin, ouvrir `https://<site>/api/admin/vapid-keys` : copier les deux clés (une seule fois, ne pas les changer ensuite sinon les appareils doivent se réabonner)
- [ ] Railway : `Push__PublicKey`, `Push__PrivateKey`
- [ ] Railway (facultatif) : `Push__Subject` = `mailto:` + courriel de contact (sinon l'adresse du site)
- [ ] Test sur iPhone : installer l'app, Compte → Notifications → Activer, puis « Envoyer un test »

## 9. GitHub
- [ ] Secret `STRIPE_SANDBOX_KEY` : la clé secrète **de test** (`sk_test_…`), pour que les essais automatiques passent aussi par le vrai bac à sable Stripe. Sans elle, ces 5 essais sont sautés. Une clé réelle, ou celle d'un autre compte Stripe, est refusée avant toute création.
- [ ] Secret `NETLIFY_BUILD_HOOK` (Netlify > Build & deploy > Build hooks) pour le déploiement automatique

## 10. Contenu et administration
Fichier `web/src/lib/site.ts` :
- [ ] `legalName` : nom légal de l'entreprise
- [ ] `email` : courriel de contact (active les boutons « Écrire » de la page Contact)
- [ ] `privacyOfficer` : responsable de la protection des renseignements personnels (Loi 25), titre et coordonnées publiés
- [ ] `address` : adresse postale
- [ ] Politique de remboursement (pages Tarifs et Conditions : « [À DÉFINIR] »)

Dans l'app (/admin) :
- [ ] Admin › Équipe et accès : donner le rôle « Contenu » à Dom (plans types, recettes, aliments, conseils du coach)
- [ ] Admin › Forfaits : revoir ce qui est gratuit ou Premium avant le lancement
- [ ] Admin › Membres › Comptes testeurs : créer les comptes des testeurs (Premium offert, mots de passe affichés une seule fois); à la fin des tests, « Supprimer tous les comptes testeurs »
- [ ] Admin › Recettes : publier quelques recettes avec photo
- [ ] Admin › Aliments › Recherches sans résultat : regarder après la première semaine

## 11. À décider
- [ ] Facteurs d'activité : IOM (1,00 à 1,48, selon le sexe) ou Mifflin (1,2 à 1,9) : réponse de Dom
- [ ] Exercice ajouté en plus du niveau d'activité, ou inclus
- [ ] Hébergement des données de santé hors Québec (Railway US East) : évaluation des facteurs relatifs à la vie privée, ou hébergeur canadien
- [ ] Mesure des conversions (ex. Plausible)
- [ ] Connexion Google : oui ou non
- [ ] Plans types : répartitions des macros, ajustements caloriques et fourchettes de résultats (`Nutrition__Projection*`, `Nutrition__TemplateDefaults`) à valider par Dom
- [ ] Liste des aliments de tous les jours (`Nutrition__EverydayFoods`) à valider par Dom

## 12. Plus tard
- [ ] Générateur automatique de plans de repas (logique à valider avec Dom)
- [ ] Photos téléversées : passer de Postgres à un stockage d'objets (R2) si elles deviennent nombreuses

## 13. Tests après la configuration
- [ ] Abonnement test : carte `4242 4242 4242 4242` avec un compte normal (pas admin), retour sur Abonnement « Premium actif »
- [ ] Portail Stripe : annulation → « Se termine le … »
- [ ] Webhook : tentatives d'envoi en 200 dans Stripe
- [ ] Admin › Membres : le membre test apparaît Premium, son MRR compte au tableau de bord
- [ ] Admin › Membres › fiche du membre test › Facturation (jamais testé sur le vrai Stripe, seulement sur un faux) : le paiement et la facture apparaissent; rembourser 1,00 $ puis vérifier le remboursement dans Stripe; « Annuler à la fin de la période » puis « Reprendre »; enfin rembourser le reste avec « Terminer aussi l'abonnement » et vérifier que le membre n'est plus Premium
- [ ] Si la clé Stripe est une clé restreinte (`rk_…`) : lui donner Paiements (lecture), Remboursements (écriture), Factures (lecture), Abonnements (écriture), Sessions Checkout (écriture), Portail client (écriture)
- [ ] Admin › Notifications : « M'envoyer un test » depuis un téléphone où les notifications sont activées
- [ ] Achat test d'un supplément (une fois les prix et la livraison inscrits dans Admin › Boutique)
- [ ] Photo du repas et « en une phrase » avec un compte Premium
- [ ] Sur iPhone, app installée : notifications, scan de code-barres, mode sombre
- [ ] « Mot de passe oublié » de bout en bout
