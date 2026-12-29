# NIRMAAN universal architecture

Audit date: 29 December 2026, at migration 0033. This file describes what exists, what is missing, and how the
"universal business platform" is built on top of it. Where the original brief and the real app differ, the real app wins.

## 1. What exists

| Part | What is used |
|---|---|
| App | React 19, Vite 8, Tailwind 4, React Router 7, plain JavaScript with type checks |
| Hosting | Cloudflare Workers static files, published from `main` |
| Database, login, files | Supabase: PostgreSQL with row level security, Auth, Storage |
| Server code | 7 edge functions, 1 of them old (`generate-site`) |
| Scheduled work | `pg_cron`: evening reminders, closing unpaid orders, trimming the activity log |
| AI | Google Gemini, called only from edge functions |
| Checks | Vitest, pgTAP database tests, ESLint, type check, build, GitHub Actions |

### Working features to preserve

| Area | Features | Where |
|---|---|---|
| Businesses | Sign up, profile, official details, owner/admin/staff roles, invites, account deletion | `businesses`, `memberships`, `business_details` |
| Website | AI builder, visual editor, drafts, version history, preview link, several pages, search | `websites`, `website_versions`, `src/templates`, `src/components/builder` |
| Shop | Items, sizes and colours, counted stock, cart, orders, QR or WhatsApp payment confirmed by the team | `products`, `product_variants`, `orders` |
| Booking | Services, staff, opening hours, requests, reminders (salons) | `booking_*`, `bookings` |
| School | Classes, marks, attendance, notices, calendar, fees, admissions, parent portal, chats | `classes` … `fee_payments` |
| Shared | Enquiries, people list, phone alerts, dashboard assistant, activity log | `enquiries`, `people`, `push_subscriptions`, `business_activity` |

## 2. The five layers, mapped to the real app

| Layer in the brief | Today | Gap |
|---|---|---|
| 1. Shared platform | Login, businesses, team, website, files, alerts, AI, usage counting, activity log | Branches, subscriptions, adjustable permissions, a list of modules |
| 2. Universal business engine | Items, orders, stock, bookings, people, enquiries, fees | Customers as records, suppliers, purchases, expenses, invoices, tasks |
| 3. Industry engines | School (deep), shop and clothing (good), salon (basic), restaurant (ordering only) | Hotel rooms, tables and kitchen, everything else |
| 4. AI business configuration | Free-text type, recognised by word matching | Structured questions, a proposal the owner confirms |
| 5. Business workspaces | One separate workspace per business, enforced by the database; a switcher for people in several | An owner cannot add a second business from the app |

`businesses` **is** the "organizations" table of the brief and `memberships` is "organization_members". They are not
renamed or copied: that would touch every access rule and give no user anything.

## 3. Conflicts between the brief and the app

1. **The type of a business was guessed from words in two places** that could disagree. Solved in phase 2: one list, and
   one answer stored by the database (`industry_id`).
2. **Hotels are treated as food businesses** and get a menu, not rooms.
3. **Only the first business of a person was opened.** Solved in phase 1b: `src/lib/workspace.js` decides once, `AppShell`
   passes the open business to every page, and no page may look it up by itself.
4. **Three fixed roles** are written into the access rules. Finer permissions must be added beside them, not instead.
5. **Money and time are Nepali only**: "Rs." in the pages, Nepal time in five migrations.
6. **Some modules cannot be switched yet.** Owners switch orders, sizes, bookings and admissions; the other school modules
   stay on, because they also decide what parents see.
7. **Advertising inside a business's workspace** conflicts with the trust needed for fees and orders. Not planned until decided.

## 4. Rules for everything new

- One app, one database, one set of access rules. No separate app per industry.
- A new industry is a list of modules plus words. A new module is built once and shared.
- AI may choose from a fixed list. It never writes code, tables or access rules.
- The database decides who may do what. The app only hides what would be refused.
- Numbers come from database queries. AI may explain them, never calculate them.
- Every button on a generated website leads to something that works.
- Labels say when something is not finished. No sample numbers in real workspaces.
