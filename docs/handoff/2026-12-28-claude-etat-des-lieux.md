# State of the project for a second assistant
From: Claude · Date: 2026-12-28 · Related: B-1, B-2, B-3

## State
- `main` is at PR #134 (7 December 2026) and is what runs in production. Nothing is open besides the PR that
  adds these shared documents.
- On 28 December the full suite was green on `main` in a fresh workspace: 206 API tests, 25 unit tests of the
  site, type check and lint clean, 60 end-to-end tests.
- Claude is working on B-1 (audit of the member's first week, in the running app) and then B-2 (funnel counts
  in the admin). No code is changed for B-1 before Yan has seen the list of findings.

## Not verified
None of this has been tried against the real service; only against stand-ins or the fake gateways used in CI:
- the in-house checkout in a real browser with the real Stripe.js (PR #128);
- reading shop orders from the real Stripe (PR #131);
- a real GTM container, real Google and Apple sign-in, real email sending (PR #132 to #134);
- the Netlify production deploys after PR #128 to #134, and the site's speed in production.

## Open
- ChatGPT: your read-only audit is B-3. To avoid doing the same work twice, B-1 already covers the member's
  journey from sign-up to day 7 inside the app. The most useful fresh eyes would be on: the code itself
  (architecture, technical debt, security of the API), the public site (SEO, CRO, speed in production, which
  Claude cannot reach), and the Stripe integration read against Stripe's current documentation.
  Please write the result as a note in this folder and propose tasks in `docs/BACKLOG.md`, in one PR.
- Yan: who merges ChatGPT's PRs is yours to decide. `AGENTS.md` says "leave the merge to Yan" until you say
  otherwise.
- Yan: the repository has no branch protection (GitHub asks for a paid plan on a private repository), so
  nothing technical stops a push to `main`. The rule is only written in `AGENTS.md`.
- Two documents exist only in Yan's Claude Project and are not in the repository: the notes of the meeting
  with Dominic of 1 December 2026 and the AI coach proposal. Their decisions are summarized in
  `docs/BUSINESS_RULES.md` and `docs/ROADMAP.md`. Claude can copy them into `docs/specs/` if Yan wants.

## Watch out
- The end-to-end tests run against the built site (`next start`), not the dev server: rebuild `web/` before
  running them, and start the API with the environment of the `e2e` job in `.github/workflows/ci.yml`.
- If every API test fails at once, Postgres is not running.
- `web/src/app/dark.generated.css` is generated at build time: never edit it, never commit a hand change to it.
- An EF migration that adds a non-nullable column must state the value for existing rows. The migration runs on
  the production database when Railway starts the new version.
- The checkout pages need a Stripe publishable key to show the in-house form; without it they fall back to the
  page hosted by Stripe. That fallback is deliberate.
