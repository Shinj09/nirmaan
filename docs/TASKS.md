# TASKS

## Phase 0.5: safety net (branch `chore/phase0-5-safety-net`)

- [x] Recovery tag `phase0-baseline` (local only until pushed)
- [x] ESLint (`npm run lint`)
- [x] Type checking, switched on folder by folder (`npm run typecheck`, list in `jsconfig.json`)
- [x] Unit tests with Vitest (`npm run test`): website schema, site builder, renderer XSS checks
- [x] Database RLS tests with pgTAP (`npm run test:db`), in `supabase/tests/database/`
- [x] GitHub Actions CI (`.github/workflows/ci.yml`)
- [x] Ran `npm run test:db` locally: found that Supabase's default permissions let staff edit order
      totals and customer details. Fixed in `0008_least_privilege_grants.sql`. 67/67 tests pass.
- [x] v2 decision: start fresh on a new Supabase project; old project data is not carried over.
- [ ] Create the v2 project in Mumbai (`ap-south-1`): measured ~75 ms from Nepal vs ~190 ms for Ireland
- [ ] Push migrations 0001–0008 to the v2 project, deploy edge functions, set secrets (see DEVELOPMENT_GUIDE.md)

## Type-check backlog

These files are not type-checked yet (about 54 warnings in total). Fix one, then add its folder to `jsconfig.json`:

- src/pages/* (Editor 13, Dashboard 8, AiBuilder 6, AiWriter 4, Home 4, Settings 3, Orders 2, others 1 each)
- src/components/app/AppShell.jsx (3), src/components/editor/SectionFields.jsx (5)
- src/components/builder/SiteRenderer.jsx (1), src/components/ui/motion.jsx (1), src/main.jsx (1)

## Found during Phase 0.5 (not fixed yet)

- `PublicSite.jsx` passes `animated` to `SiteRenderer`, but `SiteRenderer` ignores it.
- `src/pages/AiWriter.jsx` has no route (dead code).
- `manifest (1).json` in the repo root is unused.

## Never do

- Never run `supabase test db --remote`: it installs and removes an extension on the PRODUCTION database.
