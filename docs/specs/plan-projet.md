# I AM NUTRITION: Project plan (web only)

Decision 2026-10-21: no native app. Web app (installable PWA) + public website + Railway backend + Stripe.

## Architecture
- **Front end:** Next.js (React) on Netlify. One project holds the public marketing site (SSR/SEO), the user app (/app) and the pro portal (/pro). Mobile-first, installable as a PWA.
- **API:** ASP.NET Core 8 on Railway. Business logic (NutritionEngine ported from Dom's Excel), auth, Stripe webhooks, integrations.
- **DB:** Postgres on Railway (private network only), EF Core + Npgsql, migrations.
- **Files:** Cloudflare R2 (meal photos, product photos, PDF exports).
- **Auth:** ASP.NET Core Identity + JWT/httpOnly cookie. Roles: user, pro, admin.
- **Payments:** Stripe Checkout + Customer Portal + webhooks. Stripe Tax (GST/QST).
- **Email:** Resend or Postmark (verification, reminders).
- **Backups:** volume snapshots + scheduled pg_dump to R2.
- **Region:** Railway us-east (Virginia). Loi 25: privacy impact assessment (EFVP) + privacy policy disclosure.

## Sketch sections → web feasibility
| Sketch section | Web | Notes |
|---|---|---|
| 1. Food tracking | ✅ | Text search + barcode via camera (zxing-js; BarcodeDetector is not on iOS Safari) |
| 2. Personalized plans + shopping list | ✅ | Dom's engine + A/Q/I slot structure |
| 3. Habits & motivation | ✅ | Daily checklist, challenges, quotes |
| 4. Progress & analysis | ✅ | Weight, composition, calories, charts |
| 5. Community | ✅ | Feed, likes, comments, follows. Needs moderation and reporting |
| 6. Integrations | ⚠️ | Garmin, Fitbit (Google Health API), Strava, Oura OK via OAuth. **Apple Health is impossible on the web.** Google Fit is replaced by the Google Health API |
| Barcode scan / labels | ✅ | Open Food Facts |
| Database of 1M+ foods | ✅ | Dom's list (1,107) + Canadian Nutrient File + Open Food Facts |
| Healthy recipes | ✅ | Content to produce |
| Water & sleep tracking | ✅ | Manual entry, or sleep via Oura/Garmin/Fitbit |
| Smart reminders | ⚠️ | Web Push: on iPhone only if the app is installed to the home screen (iOS 16.4+). Email as fallback |
| Personalized goals | ✅ | Deficit/surplus rule to define with Dom |
| Offline mode | ⚠️ | Partial (service worker: view plan, queue entries) |
| Secure data | ✅ | TLS, encryption at rest, Loi 25 |
| AI coaching (premium) | ✅ | Claude API, with a guardrail (not medical advice) |
| Meal photo → nutrition | ✅ | Vision model, shown as "approximate" |

## Subscription (Stripe)
- 1 month: $9.99 · 6 months: $49.99 ($8.33/mo) · 12 months: $79.99 ($6.66/mo). Currency: confirm CAD.
- Free tier: to define (e.g. basic tracking + calculation; premium = plans, analysis, recipes, AI, challenges).
- Webhooks: checkout.session.completed, customer.subscription.updated/deleted, invoice.payment_failed → `subscriptions` table.
- QST: register with Revenu Québec for digital services sold to Quebec consumers; Stripe Tax handles the calculation.

## Phases
**0. Foundations (2 weeks)**: repos, CI, Railway (API + Postgres), Netlify, auth + roles, EF schema, food seed (Dom CSV + CNF), Stripe in test mode.
**1. MVP (4–5 weeks)**: landing site + pricing, onboarding (Dom's data), calculation engine + Excel parity tests, food logging (search + barcode), weekly plan + shopping list, habits/water/sleep, progress + charts, Stripe subscription + paywall.
**2. Pro (3–4 weeks)**: pro portal, client records, evaluation + questionnaires, plan building for a client, PDF export, recommended supplements.
**3. Premium (3–4 weeks)**: AI coaching, meal photo → nutrition, recipes, challenges, smart reminders.
**4. Social + integrations (3–4 weeks)**: community, Garmin/Fitbit/Strava/Oura.

## Open decisions
- Deficit/surplus rule, activity factor (see specs/excel-dom-logique.md)
- Free vs premium scope
- ~~Who validates content~~ → Dominic (bachelor's degree) has already validated the content. Source of values: Health Canada (confirmed by Yan 2026-10-21)
- Apple Health: tell the owner it's not possible on the web
- Testimonial in the mockup: use only real reviews after launch
