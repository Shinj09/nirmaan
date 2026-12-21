# DEVELOPMENT GUIDE (NIRMAAN v2)

Written for a beginner. Run each command in a terminal opened in the project folder.

## 1. One-time setup on a new computer

1. Install Node.js 24 and Docker Desktop.
2. Install the project's tools:
   ```
   npm install
   ```
3. Copy `.env.example` to `.env` and fill in the two values from
   Supabase dashboard → Project Settings → API (the URL and the **anon/publishable** key).
   Never put the `service_role` / secret key in `.env` or in any frontend file.

## 2. Everyday commands

| What | Command |
|---|---|
| Run the app at http://localhost:5173 | `npm run dev` |
| All checks before saving work (lint, types, unit tests, build) | `npm run check` |
| Unit tests only | `npm run test` |
| Start the local database (Docker must be running) | `npx supabase start` |
| Database security tests (local only) | `npm run test:db` |
| Rebuild the local database from the migrations | `npx supabase db reset` |
| Stop the local database (frees memory) | `npx supabase stop` |

`npx supabase db reset` deletes the LOCAL test database only. It never touches the real project
unless you add `--remote` or `--linked`, so **never add those flags to `db reset`**.

## 3. Changing the database

1. Create a new file in `supabase/migrations/`, numbered after the last one (e.g. `0009_branches.sql`).
   Never edit a migration that has already been pushed to the real project.
2. Every new table needs, in the same file:
   - `business_id uuid not null references public.businesses(id)` if it belongs to a business,
   - `alter table ... enable row level security;` and policies,
   - explicit `grant` lines. Since migration 0008 new tables start with NO browser permissions.
3. Add tests in `supabase/tests/database/` showing that Business A cannot see or change Business B's rows.
4. `npx supabase db reset` then `npm run test:db`. Everything must pass.
5. Only then push to the real project: `npx supabase db push` (it shows the list and asks to confirm).

**Never run `supabase test db --remote`**: it installs and removes an extension on the real database.

## 4. The real (hosted) Supabase project for v2

Set these once in the Supabase dashboard of the v2 project:

- **Authentication → Sign In / Providers → Email**: confirm email ON, minimum password length 8 or more.
- **Authentication → URL Configuration**: Site URL = your live website address; add `http://localhost:5173` to Redirect URLs.
- **Edge Functions → Secrets**: `GEMINI_API_KEY` (required), `CHAT_SALT` (any long random text, required),
  optional: `GEMINI_MODEL`, `GEMINI_API_KEY_CHAT`, `GEMINI_CHAT_MODEL`, `LANDING_CHAT_ENABLED`,
  `CHAT_IP_LIMIT`, `CHAT_DAILY_LIMIT`, `CHAT_CONTACT`.
  `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided by Supabase automatically.

Then, from this folder:
```
npx supabase link --project-ref <your-project-ref>
npx supabase db push
npx supabase functions deploy
```

Before using real customer data with the AI features, check that your Gemini API key is on a paid tier:
on the free tier Google's terms allow it to use the content you send to improve its products.

## 5. Deploying the website (Cloudflare)

The site is built with the values in `.env` at build time. After switching projects, rebuild and redeploy
so the live site talks to the new database.

## 6. If something goes wrong

- Go back to the state before Phase 0.5: `git switch main` (your work stays on its branch).
- The tag `phase0-baseline` marks the last version before Phase 0.5.
