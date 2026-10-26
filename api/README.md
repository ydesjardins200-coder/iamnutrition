# API: ASP.NET Core 8

## Structure
```
src/IamNutrition.Core   Nutrition engine (no dependencies), reproduces Dom's Excel
src/IamNutrition.Api    Minimal APIs, EF Core/Npgsql, Identity (cookie), Stripe
tests/                  xUnit: Excel parity, engine, API integration (real Postgres)
```

## Commands
```bash
dotnet tool restore
dotnet test                                   # needs Postgres (TEST_PG, default Host=localhost;Username=postgres;Password=dev)
dotnet run --project src/IamNutrition.Api     # http://localhost:5080, Swagger at /swagger
dotnet ef migrations add <Name> -p src/IamNutrition.Api -s src/IamNutrition.Api -o Data/Migrations
```
Migrations are applied automatically at startup. The food list is imported if the table is empty.

## Endpoints (summary)
| Route | Access | Description |
|---|---|---|
| `POST /api/auth/register`, `POST /api/auth/login?useCookies=true` | public | Identity (httpOnly cookie `iam_session`) |
| `POST /api/auth/logout` | user | |
| `GET /api/me` | user | id, email, roles, premium, hasProfile |
| `POST /api/calc` | public (120/min/IP) | Calculator without an account (metric or imperial) |
| `GET/PUT /api/profile`, `GET /api/profile/targets` | user | Profile + targets |
| `GET /api/foods?q=&group=` · `POST /api/foods/compute` | user | Accent-insensitive search, totals |
| `GET /api/meta/exercises`, `/api/meta/activity-levels` | public | Catalogs |
| `GET /api/billing/status` · `POST /api/billing/checkout` · `POST /api/billing/portal` | user | Stripe |
| `POST /api/billing/webhook` | Stripe | Signature verified |
| `POST /api/admin/users/{email}/roles` | admin | Grant `pro` / `admin` |
| `GET /api/dashboard?date=` | user | Day summary: targets, consumed, meals, water/habits, latest weight, streak |
| `GET /api/journal/{date}` · `POST /api/journal` · `PATCH/DELETE /api/journal/entries/{id}` · `GET /api/journal/recent-foods` | user | Food journal by meal |
| `GET /api/weight?days=` · `PUT/DELETE /api/weight/{date}` | user | Weigh-ins (the latest one updates the profile) |
| `GET/PUT /api/habits/{date}` | user | Water glasses + 4 fixed habits |
| `GET /api/foods/barcode/{code}` | user | Barcode (EAN/UPC): our database, then Open Food Facts (no key); the product is saved for the next scan |
| `GET /api/journal/photo/status` · `PUT …/consent` · `POST /api/journal/photo` | premium | Meal photo: consent (Law 25), analysis (provider `MealPhoto:Provider` = Disabled / Fake / Anthropic), foods matched to our database; the photo is never stored |
| `GET /api/notifications` · `PUT …/settings` · `POST/DELETE …/devices` · `POST …/test` | user | Web Push: devices, reminder preferences (meals, weigh-in, water, plan, pro), test; reminders sent by a background loop in the member's time zone |
| `GET /api/admin/vapid-keys` | admin | Generates a VAPID key pair for `Push__PublicKey` / `Push__PrivateKey` (nothing stored) |
| `GET /api/my-foods` · `POST/PUT …/foods` · `POST/PUT/GET …/recipes` · `DELETE …/{id}` | user | Own foods (label values) and recipes (ingredients → values per portion); private, versioned on edit |
| `GET /api/journal/days?from=&to=` | user | Days with at least one journal entry (max 62 days), for the week strip |
| `POST /api/journal/copy` · `GET /api/recap/week` | user | Copy a meal or a whole day; weekly recap (days logged, averages vs targets, water, habits, weight, tip) |
| `GET/POST /api/meal-plans` · `GET/PUT/DELETE /api/meal-plans/{id}` | premium | Meal plans (weekly or single day), Excel structure: per meal A, A, Q, I, I, I + snack A, Q, I |
| `PUT /api/meal-plans/{id}/slots` · `POST …/copy-day` · `GET …/grocery` · `POST …/to-journal` | premium | Fill/clear a typed slot, copy a day, grocery list, copy a day into the journal |
| `POST /api/account/password` · `GET /api/account/export` · `DELETE /api/account` | user | Password, data export, deletion (Law 25) |
| `POST /api/account/forgot-password` · `POST /api/account/reset-password` | public (forms limit) | Reset link by email (2 h, single use); same answer whether the account exists or not |
| `GET/POST /api/pro/clients` · `GET/PUT/DELETE /api/pro/clients/{id}` | pro | The pro's clients (no account), targets computed by the engine |
| `…/clients/{id}/weights` · `…/notes` · `…/questionnaires` · `GET /api/pro/questionnaires/templates` | pro | Weigh-ins, notes, Excel questionnaires (habits, review) |
| `/api/pro/clients/{id}/meal-plans/…` | pro | Same meal plan routes as members (no journal copy) |
| `GET/POST /api/admin/plan-templates` · `GET/PUT …/{id}/meta` · `DELETE …/{id}` | admin | Plan templates written by Dom (goal, macro split, calorie adjustment, publish) |
| `/api/admin/plan-templates/{id}` · `…/slots` · `…/copy-day` · `…/grocery` | admin | Template content: same routes as a meal plan |
| `GET /api/plan-templates` · `GET …/{id}` · `GET …/{id}/grocery` | premium | Published templates, portions scaled to the member's macros, expected results (estimate) |
| `POST /api/plan-templates/{id}/start` | premium | Copy the scaled plan into "Mes plans" and open a program (day, week or month) |
| `GET /api/plan-programs/current` · `POST …/current/end` | premium | Program follow-up: expected range vs weigh-ins |
| `POST /api/admin/pro-access-requests/{id}/grant` | admin | Grants the pro role to the account with that email + email |
| `POST …/clients/{id}/invitation` · `GET/DELETE …/clients/{id}/link` · `GET …/clients/{id}/app` | pro | Invite the client to link their account, link status/revocation, the client's journal/weigh-ins/habits (linked only) |
| `GET/POST/DELETE …/clients/{id}/supplements` | pro | Recommended supplements (shop product ids) |
| `GET /api/invitations/{code}` · `POST …/accept` (consent required) · `POST …/decline` | user | Client side of the invitation |
| `GET /api/account/pros` · `DELETE /api/account/pros/{linkId}` | user | Linked professionals, withdrawal of consent |
| `GET /api/shared/plans[/{id}[/grocery]]` · `POST /api/shared/plans/{id}/to-journal` · `GET /api/shared/supplements` | user | Plans and recommendations from linked pros |
| `POST /api/pro/access-requests` · `GET /api/admin/pro-access-requests` | public (5/10 min/IP) · admin | Pro portal access requests |

## Deploying on Railway
1. New project → **Deploy from GitHub repo** → `iamnutrition`. In the service: **Settings → Root Directory = `/api`** (railway.json + Dockerfile are picked up automatically).
2. Add a **Postgres** service to the same project. In the API: variable `DATABASE_URL = ${{Postgres.DATABASE_URL}}` (private network, no TLS).
3. Region: **US East (Virginia)** for the API and the DB.
4. Variables:
   ```
   App__WebUrl=https://<site>.netlify.app
   Admin__Email=...            Admin__Password=...
   Stripe__SecretKey=sk_test_...
   Stripe__WebhookSecret=whsec_...
   Stripe__Prices__Monthly=price_...   Stripe__Prices__SixMonths=price_...   Stripe__Prices__Yearly=price_...
   Stripe__AutomaticTax=false   (true once Stripe Tax is configured)
   ```
5. Generate a public domain (Settings → Networking). This is the `API_URL` used by Netlify.

## Stripe setup (test mode)
1. **Product** "I AM NUTRITION Premium" with 3 recurring prices in CAD:
   - $9.99 every **1 month** → `Stripe__Prices__Monthly`
   - $49.99 every **6 months** → `Stripe__Prices__SixMonths`
   - $79.99 every **1 year** → `Stripe__Prices__Yearly`
2. **Webhook** → `https://<api>/api/billing/webhook`, events:
   `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`.
   Copy the signing secret → `Stripe__WebhookSecret`.
3. **Customer portal** (Settings → Billing → Customer portal): enable cancellation and plan changes between the 3 prices.
4. **Taxes:** register for GST/QST, enable Stripe Tax, then `Stripe__AutomaticTax=true`.

## Nutrition settings
Every value in `NutritionSettings` can be overridden through configuration, e.g.:
```
Nutrition__GoalAdjustmentPct__Lose=-0.20
Nutrition__MinKcalFemale=1200
```

## Shop (supplements)

Prices charged come **only** from the `Shop` section (environment variables on Railway), never from the browser:

```
Shop__ShippingCents=1200                     # flat shipping fee (cents CAD)
Shop__FreeShippingFromCents=10000            # optional: free shipping from this subtotal
Shop__Products__proteine__PriceCents=5999
Shop__Products__greens__PriceCents=...
# ids: proteine, greens, electrolytes, pre-entrainement, creatine, esto-control, probio-7, cool-down, synermag
```

As long as a price or the shipping fee is missing, `POST /api/shop/checkout` returns 503 ("La boutique n'est pas encore ouverte").
The same prices must be entered in `web/src/lib/supplements.ts` (`priceCents`) for display; on mismatch the API returns 409.
Payment: Stripe Checkout `mode=payment`, guest or logged in, delivery address and phone collected by Stripe,
taxes via Stripe Tax if `Stripe__AutomaticTax=true`. Orders are visible in the Stripe dashboard.
