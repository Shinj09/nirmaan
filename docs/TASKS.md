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

## AI builder v2 (branch `feat/ai-builder-v2`)

Stage 1, built and tested (92 tests), NOT yet deployed or tried with the real AI:
- [x] Photos to products: product photos and printed price lists are read by Gemini vision; owner reviews every row; a product photo becomes its picture; prices are never invented
- [x] Inspiration from a website link (Google reads the page) or screenshots: style only (colours, mood, section order), never words, logos, photos or prices
- [x] Builder knows the owner's products and the inspiration, so it asks fewer questions
- [x] Pro design pass in plain code: unreadable colours fixed automatically, section order from inspiration, design checklist (headline length, contact method, SEO text, photos)
- [x] No database change needed (photo reads share the existing 10/day "menu_import" allowance)
- [x] Deploy `ai-builder` to the Tokyo project (Stage 1 version)
- [ ] Try each feature with real photos and a real website
- [ ] Optional env var `GEMINI_VISION_MODEL` if the default model reads photos poorly

UI v2, built and tested (120 tests), NOT deployed; the new AI prompt is NOT on Tokyo yet:
- [x] Dashboard themes (Himalaya, Ocean, Rose, Saffron, Aurora, Graphite) and a glass on/off switch, saved on the device (Appearance button in the sidebar)
- [x] Glass panels, Framer Motion page and panel transitions, the AI orb and a draggable floating AI button (same look as the Shift AI assistant)
- [x] Builder redesigned like Base44: prompt-first start screen, then chat on the left and a live preview on the right with computer/tablet/phone sizes, theme drawer, checks and Publish
- [x] Website themes (8 presets), button shape (pill/rounded/square), button colour including any custom colour, in the builder and the Editor
- [x] Facebook, Instagram, TikTok links and email on the website (contact section and footer); only real https links to those sites are accepted
- [x] AI asks what they sell and offers "Add product photos" in the chat; photos become products with prices on the website
- [x] No database change (all new website settings live in the saved website JSON with safe defaults)
- [ ] Deploy the updated `ai-builder` (asks about products, social links and email) to Tokyo
- [ ] Dark mode; many pages still use plain white cards
- [ ] The dashboard theme also tints some grey text on the public site, but only on the owner's own device

Industry packs (schools and consultancies), built and tested (155 unit + 83 database tests), NOT deployed:
- [x] Website "industry" (restaurant, shop, school, consultancy, other) from the business type; schools and consultancies get no cart, their main button opens the enquiry form
- [x] New website sections: services/programmes with prices, steps, team/teachers, reviews, FAQ, key numbers, notices/events, call to action, enquiry form
- [x] Enquiry form with spam traps (hidden field, too-fast send) and an Enquiries inbox in the dashboard (call, WhatsApp, mark contacted, close)
- [x] Migration 0009_enquiries.sql: visitors can only send through submit_enquiry() (published sites only, 3 per phone per hour, 60 per business per hour); members read and change only the status
- [x] AI builder asks school and consultancy questions, writes services, steps and FAQ, never invents reviews, numbers, results or staff names
- [x] Design checks suggest real reviews, team and FAQ for schools and consultancies
- [ ] Push migration 0009 to Tokyo (needs founder approval) and deploy the updated ai-builder
- [x] Enquiry alerts on the owner's phone/computer (Web Push, branch feat/alerts-and-speed); email and WhatsApp alerts not done
- [ ] Order alerts by Web Push (orders still rely on the dashboard sound and red number)
- [ ] iPhone alerts need an app manifest and icons so the site can be added to the Home Screen
- [ ] Data retention: decide how long enquiries are kept, and add delete/export for the owner
- [ ] Online booking calendar for consultancies (time slots)

Launch readiness: alerts and speed (branch feat/alerts-and-speed), NOT deployed:
- [x] Pages load on demand; a business website no longer downloads the login library, dashboard, editor or AI builder (about 274 kB -> 175 kB compressed for a visitor)
- [x] Migration 0010_enquiry_alerts.sql: push_subscriptions (each member sees only their own devices), claim_enquiry_alert() and forget_push_endpoints() for the service role only, submit_enquiry returns the id
- [x] Edge function notify-enquiry: one alert per enquiry, only within 10 minutes, removes dead devices; tested locally against the real Google push service
- [x] "Alerts on this device" switch on the Enquiries page, service worker (no offline caching), "(n) NIRMAAN" in the tab title
- [ ] Founder: create VAPID keys and set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT secrets on Tokyo; push 0010; deploy notify-enquiry
- [ ] Test on a real Android phone after deploy

Stage 2: shop-style storefront (Daraz / Ozone / cosmetics look). Needs a database migration, so ask first:
- [ ] Product columns: sale price (compare-at), brand, badge (New/Sale), several photos, stock status
- [ ] New website blocks: product grid with category filter and search, category tiles, promo banner, trust strip (delivery, returns), FAQ, announcement bar
- [ ] Renderer, editor fields and schema tests for each new block
- [ ] Product photos with automatic background tidy and consistent sizing

Stage 3: smarter and cheaper AI
- [ ] Strict JSON schema output for the chat answer (fewer retries), one-shot "build from everything I have"
- [ ] Section-by-section rewrite ("make this headline shorter") so small changes do not rebuild the whole site
- [ ] Bulk edit by chat ("raise all lipstick prices by 10%") with a preview and confirmation

Stage 4: design quality
- [ ] AI design critique of a screenshot of the finished page
- [ ] Mobile preview checks, image alt-text suggestions, Nepali/English side-by-side

Known limits: Gemini cannot read many shop sites (Daraz hides content from tools), so screenshots are the reliable path.
MenuTab (typed menu) still has its own copy of the review table; share it with the photo tab when Stage 2 touches products.
