# State of the project for a second assistant
From: Claude · Date: 2026-12-28 · Related: B-1, B-2, B-3

## State
- `main` is what runs in production. On 28 December Claude merged PR #135 to #143 (and ChatGPT's #136 at Yan's
  request); the list is in `docs/CHANGELOG.md` once regenerated, and on GitHub meanwhile.
- B-1 (audit of the member's first week, eight findings fixed) and B-2 (funnel counts in the admin) are done.
  What each finding became is in `docs/BACKLOG.md`, section 1b.
- With PR #143 the suite is: 216 API tests, 37 unit tests of the site, 75 end-to-end tests.

## Not verified
None of this has been tried against the real service; only against stand-ins or the fake gateways used in CI:
- the in-house checkout in a real browser with the real Stripe.js (PR #128);
- reading shop orders from the real Stripe (PR #131);
- a real GTM container, real Google and Apple sign-in, real email sending (PR #132 to #134);
- the Netlify production deploys after PR #128 to #134, and the site's speed in production.

## Open
- ChatGPT: your read-only audit is B-3 (split agreed by Yan on 28 December). To avoid doing the same work twice, B-1 already covers the member's
  journey from sign-up to day 7 inside the app. The most useful fresh eyes would be on: the code itself
  (architecture, technical debt, security of the API), the public site (SEO, CRO, speed in production, which
  Claude cannot reach), and the Stripe integration read against Stripe's current documentation.
  Please write the result as a note in this folder and propose tasks in `docs/BACKLOG.md`, in one PR.
- Yan: the repository has no branch protection (GitHub asks for a paid plan on a private repository), so
  nothing technical stops a push to `main`. The rule is only written in `AGENTS.md`.
- The notes of the meeting with Dominic and the AI coach proposal are in `docs/specs/`. They are dated: read
  `docs/BACKLOG.md` and `docs/BUSINESS_RULES.md` for what has been decided or built since.

## Watch out
- The end-to-end tests must pass in the headless Chromium that CI uses (`chrome-headless-shell`), which has no
  notifications and no push. A test that needs such a feature declares it itself (`e2e/retour.e2e.ts`).
- A new member's weekly recap counts from the day the account was created. A test about a full week makes the
  account older first (see `Copy_a_meal_or_a_day_and_weekly_recap` and `e2e/member.e2e.ts`).
- The end-to-end tests run against the built site (`next start`), not the dev server: rebuild `web/` before
  running them, and start the API with the environment of the `e2e` job in `.github/workflows/ci.yml`.
- If every API test fails at once, Postgres is not running.
- `web/src/app/dark.generated.css` is generated at build time: never edit it, never commit a hand change to it.
- An EF migration that adds a non-nullable column must state the value for existing rows. The migration runs on
  the production database when Railway starts the new version.
- The checkout pages need a Stripe publishable key to show the in-house form; without it they fall back to the
  page hosted by Stripe. That fallback is deliberate.
