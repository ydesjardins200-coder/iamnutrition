# Mise en ligne : variables et réglages à faire en un seul jet

Liste unique de tout ce qui reste à configurer hors du code. À cocher au moment de la mise en ligne.
Ne jamais mettre de vraie clé dans ce fichier ni dans le dépôt.

## 1. Stripe (tableau de bord, mode test d'abord)
- [ ] Produit « I AM NUTRITION Premium », 3 prix récurrents en CAD : 9,99 $ / mois, 49,99 $ / 6 mois (intervalle personnalisé), 79,99 $ / an
- [ ] Webhook vers `https://iamnutrition-production.up.railway.app/api/billing/webhook`, événements :
  `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`,
  `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`
- [ ] Portail client : annulation, carte, factures, changement de forfait entre les 3 prix
- [ ] Plus tard : inscription TPS/TVQ, Stripe Tax, puis `Stripe__AutomaticTax=true`

## 2. Railway (service API)
Déjà en place : `DATABASE_URL`, `App__WebUrl`, `Admin__Email`, `Admin__Password`.

| Variable | Valeur |
|---|---|
| `Stripe__SecretKey` | `sk_test_…` (puis `sk_live_…`) |
| `Stripe__WebhookSecret` | `whsec_…` |
| `Stripe__Prices__Monthly` | `price_…` (9,99 $) |
| `Stripe__Prices__SixMonths` | `price_…` (49,99 $) |
| `Stripe__Prices__Yearly` | `price_…` (79,99 $) |
| `Stripe__AutomaticTax` | `false` |
| `Shop__Products__<id>__PriceCents` | prix en cents avant taxes, pour chaque supplément : `proteine`, `greens`, `electrolytes`, `pre-entrainement`, `creatine`, `esto-control`, `probio-7`, `cool-down`, `synermag` |
| `Shop__ShippingCents` | frais de livraison fixes, en cents |
| `Shop__FreeShippingFromCents` | livraison gratuite à partir de (cents), facultatif |

Les prix des suppléments affichés sur le site sont dans `web/src/lib/supplements.ts` et doivent être identiques (sinon le paiement est refusé).

## 2a000. Sécurité
- [ ] Même valeur secrète (longue, aléatoire) des deux côtés : Netlify `IAM_PROXY_SECRET` et Railway `RateLimits__ProxySecret` (les limites de débit voient alors le vrai visiteur). Vérifier : `https://<site>/api/meta/rate-key` répond `"proxy"`
- [ ] Courriels (Resend) requis pour la confirmation des adresses : sans confirmation, impossible d'accorder l'accès pro
- [ ] Lire et faire valider `docs/efvp.md` (brouillon d'évaluation des facteurs relatifs à la vie privée)

## 2a00. Sauvegardes et surveillance (voir docs/exploitation.md)
- [ ] Railway → Postgres → Backups : cocher Daily, Weekly et Monthly
- [ ] Railway → Postgres → Networking : activer l'accès public (TCP Proxy) pour la copie hors Railway
- [ ] GitHub, secrets : `BACKUP_DATABASE_URL` (URL publique Postgres), `BACKUP_PASSPHRASE` (phrase gardée dans un gestionnaire de mots de passe)
- [ ] GitHub, variables : `PROD_WEB_URL`, `PROD_API_URL` (surveillance chaque heure)
- [ ] Lancer une fois « Sauvegarde de la base » et « Surveillance » à la main (onglet Actions)
- [ ] Désigner le responsable de la protection des renseignements personnels et publier son titre et ses coordonnées

## 2a0. Notifications (rappels sur le téléphone)
Sans ces variables, les notifications restent cachées.
- [ ] Connecté avec le compte admin, ouvrir `https://<site>/api/admin/vapid-keys` : copie les deux clés (une seule fois, ne pas les changer ensuite sinon les appareils doivent se réabonner)
- [ ] Railway : `Push__PublicKey`, `Push__PrivateKey`
- [ ] Railway (facultatif) : `Push__Subject` = `mailto:` + courriel de contact (sinon l'adresse du site)
- [ ] Test sur iPhone : installer l'app, Compte → Notifications → Activer, puis « Envoyer un test »

## 2a. Photo du repas (Claude, facultatif)
Sans ces variables, le bouton photo reste caché.
- [ ] `MealPhoto__Provider` = `Anthropic`
- [ ] `MealPhoto__ApiKey` = clé de la console Anthropic (console.anthropic.com)
- [ ] `MealPhoto__Model` : par défaut `claude-haiku-5-5`, à confirmer (coût et qualité) au moment d'activer
- [ ] `MealPhoto__DailyLimit` : 20 analyses par membre par jour par défaut
- [ ] Politique de confidentialité : mentionner l'envoi des photos à Anthropic (États-Unis), sans conservation

## 2b. Courriels (Resend)
Le code est prêt (bienvenue, mot de passe oublié, confirmation des demandes pro). Sans ces variables, rien n'est envoyé.
- [ ] Compte sur resend.com, domaine d'envoi vérifié (enregistrements DNS SPF/DKIM chez le registraire du domaine)
- [ ] Railway : `Email__Provider=resend`, `Email__ApiKey=re_…`, `Email__From=I AM NUTRITION <bonjour@domaine>`, `Email__ReplyTo=` (facultatif)
- [ ] Test : « Mot de passe oublié » sur le site, puis le lien reçu

## 3. GitHub
- [ ] Secret `NETLIFY_BUILD_HOOK` (Netlify > Build & deploy > Build hooks) pour le déploiement automatique

## 4. Contenu du site (`web/src/lib/site.ts`)
- [ ] `legalName` : nom légal de l'entreprise
- [ ] `email` : courriel de contact (active les boutons « Écrire » de la page Contact)
- [ ] `privacyOfficer` : responsable de la protection des renseignements personnels (Loi 25)
- [ ] `address` : adresse postale
- [ ] Politique de remboursement (pages Tarifs et Conditions : « [À DÉFINIR] »)

## 5. À décider
- [ ] Facteurs d'activité : IOM (1,00 à 1,48, selon le sexe) ou Mifflin (1,2 à 1,9) — réponse de Dom
- [ ] Exercice ajouté en plus du niveau d'activité, ou inclus
- [ ] Hébergement des données de santé hors Québec (Railway US East) : évaluation des facteurs relatifs à la vie privée, ou hébergeur canadien
- [ ] Envoi de courriels (mot de passe oublié, confirmation des demandes pro) : choisir un fournisseur
- [ ] Mesure des conversions (ex. Plausible)
- [ ] Connexion Google : oui ou non
- [ ] Nom de domaine (ex. iamnutrition.ca) : requis pour les courriels, puis à brancher sur Netlify et dans `App__WebUrl`
- [ ] Plans types : répartitions des macros, ajustements caloriques et fourchettes de résultats (`Nutrition__Projection*`, `Nutrition__TemplateDefaults`) à valider par Dom
- [ ] Donner le rôle `admin` au compte de Dom pour qu'il écrive les plans types (`POST /api/admin/users/{courriel}/roles`)

## 5b. Plus tard
- [ ] Photos des aliments (environ 300 photos de base via Pexels, planche à valider par Dom)
- [ ] Générateur automatique de plans de repas (logique à valider avec Dom)

## 6. Tests après la configuration
- [ ] Abonnement test : carte `4242 4242 4242 4242` avec un compte normal (pas admin), retour sur Abonnement « Premium actif »
- [ ] Portail Stripe : annulation → « Se termine le … »
- [ ] Webhook : tentatives d'envoi en 200 dans Stripe
- [ ] Achat test d'un supplément (une fois les prix en place)
