# I AM NUTRITION

Web nutrition and training app (installable PWA) with a public site, a user app, a pro portal and Stripe subscriptions.

## Structure

```
api/    ASP.NET Core 8 API (Railway, Root Directory = /api)
web/    Next.js front: public site + /app + /pro (Netlify, Base directory = web)
docs/   Specs, food list (aliments_dom.csv)
```

## Stack
- API: ASP.NET Core 8, EF Core + Npgsql, ASP.NET Identity (httpOnly cookie), Stripe.NET
- DB: Postgres on Railway (private network)
- Front: Next.js (App Router) + TypeScript, deployed on Netlify
- Files: Cloudflare R2 (S3-compatible)

## Local development

### API
```bash
cd api
# Local Postgres: docker run -p 5432:5432 -e POSTGRES_PASSWORD=dev postgres:16
export ConnectionStrings__Default="Host=localhost;Database=iam;Username=postgres;Password=dev"
dotnet run --project src/IamNutrition.Api   # http://localhost:5080, Swagger /swagger
dotnet test                                 # needs Postgres (TEST_PG)
```

### Web
```bash
cd web
npm install
API_URL=http://localhost:5080 npm run dev
```

## Environment variables

### API (Railway)
| Variable | Description |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (Railway), or `ConnectionStrings__Default` |
| `Stripe__SecretKey` | `sk_test_...` / `sk_live_...` |
| `Stripe__WebhookSecret` | `whsec_...` |
| `Stripe__Prices__Monthly` / `SixMonths` / `Yearly` | Stripe Price IDs |
| `App__WebUrl` | Front-end URL (CORS + Stripe redirects) |
| `Admin__Email` / `Admin__Password` | Admin account created at startup if missing |

### Web (Netlify)
| Variable | Description |
|---|---|
| `API_URL` | Public URL of the Railway API. The front end proxies `/api/*` to it (same-origin session cookie) |

## Docs
- **[Shared rules for AI assistants](AGENTS.md)**: read first
- [À faire](docs/BACKLOG.md) · [Roadmap](docs/ROADMAP.md) · [Business rules](docs/BUSINESS_RULES.md) · [Design system](docs/DESIGN_SYSTEM.md) · [Nutrition engine](docs/NUTRITION_ENGINE.md) · [Changelog](docs/CHANGELOG.md) · [Hand-off notes](docs/handoff/README.md)
- [Mise en ligne : variables et réglages à faire](docs/todo-mise-en-ligne.md)
- [Project plan](docs/specs/plan-projet.md)
- [Logic extracted from Dom's Excel](docs/specs/excel-dom-logique.md)

## Deployment
- **API → Railway:** see [api/README.md](api/README.md) (Root Directory `/api`, Postgres, Stripe variables).
- **Web → Netlify:** New site from Git → `iamnutrition`, **Base directory = `web`**, variable `API_URL` = public URL of the Railway API. Then on Railway: `App__WebUrl` = Netlify URL.

## Parity with Dom's Excel
`tools/excel-parity/` regenerates `api/tests/IamNutrition.Tests/Fixtures/excel-parity-cases.json`: injects profiles into the Excel (decrypted, never committed), recalculates it with LibreOffice and extracts the values.
