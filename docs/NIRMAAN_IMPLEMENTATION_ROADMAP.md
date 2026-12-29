# Implementation roadmap

Each phase is small, tested alone, and leaves the app working. A phase is done when its checks pass, not when its pages exist.

| Phase | Content | State |
|---|---|---|
| 0 | Audit and these six files | done, 29 December 2026 |
| 1 | Activity log, boundary test for all tables | live |
| 1b | Switch between businesses, for people who belong to several | merged |
| 2 | Industry and module lists in the database and code; one stored answer for the type | live |
| 3 | Sign-up questions, proposal, owner confirms | live |
| 4 | Switching modules on and off, checked by the database | live |
| 5 | Website sections follow the modules | live |
| 6 | Customers; later tasks and suppliers | customers in review, `0036` is live; the rest is planned |
| 7 | Hotel rooms; counter sales (POS); tables and kitchen | after the salon trial |
| 8 | eSewa/Khalti, email, WhatsApp and social messages | waits for provider accounts |
| 9 | AI helper: guard rails, cached general answers, fast replies, voice | first part: the website chat bot that fills the cart, live but off everywhere and not tried with the real AI; services and the booking button need `0038` and `shop-bot` deployed again; the rest is planned |
| 10 | Agent tools and automation rules | waits for a decision on where the agent runs |
| 11 | Reports, subscriptions, limits | planned; advertising undecided |
| 12 | Load, security and recovery tests | runs through all phases |

Dependencies: 3 and 4 need 2. 5 needs 4. 7 needs 4. 10 needs the tools from 9. 11 needs 4.

## Before a wide launch, whatever the phase

One real salon using bookings; a real QR payment; phone alerts seen on real phones; daily backups; an account deletion on the live site.

## The brief's acceptance criteria, today

| # | Criterion | Today |
|---|---|---|
| 1 | A new business can register | yes |
| 2 | It can describe its operations | partly: type and description |
| 3 | NIRMAAN recommends an industry | no |
| 4 | The owner confirms or changes it | partly: type can be changed |
| 5 | The right workspace is created | for six kinds of business |
| 6 | Modules can be switched on and off | five of them |
| 7 | The right navigation appears | yes for school, salon and shops; hotels look like restaurants |
| 8 | The website uses the right template | partly |
| 9 | Website features reach the real backend | yes: orders, bookings, enquiries, admissions |
| 10 | Records are separate per business | yes, tested |
| 11 | Staff see only permitted pages | yes, with three fixed roles |
| 12 | AI reads real business data | yes, in the dashboard assistant |
| 13 | Hermes performs approved operations | no |
| 14 | Payments are verified | by the team, not by a provider |
| 15 | Existing features still work | yes, checked with every change |

## Decisions the founder must make

1. Pharmacy, clinics and bars: only after checking the law, or not at all.
2. Hermes: which product, where it runs and who pays for it.
3. Advertising: whether to show any inside a business's workspace.
4. Payment providers: whether each business brings its own merchant account.
