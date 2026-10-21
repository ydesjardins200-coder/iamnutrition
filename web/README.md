# Web: Next.js

Public site (`/`, `/calculateur`, `/tarifs`, `/connexion`, `/inscription`), user app (`/app/*`) and pro portal (`/pro`).

- `/api/*` is proxied to the API (`API_URL`, see `next.config.ts`): the `iam_session` session cookie stays same-origin.
- `src/middleware.ts` redirects to `/connexion` when there is no session cookie; the API checks roles and premium status.
- Installable PWA (`src/app/manifest.ts`).

```bash
npm install
API_URL=http://localhost:5080 npm run dev
```
