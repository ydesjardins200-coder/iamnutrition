# Roadmap

## Vision

« Mange. Bouge. Complète. Un seul plan. » One plan where the plate, the training and the supplements talk to each
other, for Quebec adults, in Quebec French. Three pillars the member reaches in one tap: nutrition, training,
products. The public site sells « la méthode I AM NUTRITION »; the app delivers it.

Decisions that frame everything (Yan and Dominic, autumn 2026):
- Web only: an installable PWA, no native app.
- Two tiers, Free and Premium (9.99 $ a month, 49.99 $ for 6 months, 79.99 $ a year, CAD). The free tier is real
  and presented as « Commence gratuitement »; there is no Premium trial.
- Professionals (trainers, coaches) have a portal, follow their clients with consent, and bring members in with
  a promo code that earns them a commission.
- The shop sells the house supplements, with one-click purchase for members.

## Where we are (28 December 2026)

Built and in production, in sandbox for payments: tracking (journal, barcode, meal photo, sentence entry), targets
from Dominic's engine, meal plans and plan templates, recipes, grocery list, habits, weight and progress, badges
and weekly story, training (exercises, plans, programs), products and shop with one-click purchase, pro portal,
referral codes and commissions, two ad spaces, admin (members, content, plans, shop, orders, billing, team),
in-house checkout, public site redone. See `docs/CHANGELOG.md`.

Built and dormant until Yan sets the variables: email (Resend), audience measurement with consent (GTM),
Google and Apple sign-in.

## Order of the next releases

1. **Launch readiness** (blocks the launch, mostly Yan): Stripe sandbox tests, the domain, the company's legal
   information, the lawyer's review, product prices and photos, then Stripe in live mode and Resend.
2. **Retention in the first week** (done, B-1 and B-2): the journey was fixed and is measured in the admin; act on
   the numbers once there are members.
3. **Content-ready surfaces** (built, B-4 and B-5): product pages and testimonials wait for their content; three
   search guides are online.
4. **Dominic's answers** (B-11 to B-14): free starter plan, training calories added to the day's targets,
   product suggestions from deficiencies, what the health check changes.
5. **Later**: AI coach (proposal written, nothing coded), pro version on a second backend (B-15), wearables
   (Garmin, Fitbit, Strava, Oura; Apple Health is not reachable from the web), community.

The task list with owners is `docs/BACKLOG.md`. This file changes when the order changes, not at every PR.
