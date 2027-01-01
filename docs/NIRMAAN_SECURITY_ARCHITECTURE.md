# Security architecture

This repository is public. This file describes the protections, not live data or details that would help an attacker.

## Who may do what

| Role | Rights |
|---|---|
| Visitor | Reads published websites; sends orders, bookings, enquiries and applications through checked functions |
| Parent | Reads their own children only, after a one-time code from the school |
| Staff | Daily work, and confirming payments unless the owner switches that off. No refunds, website, fees, admissions or payment settings |
| Admin | Runs the business, also confirms payments and writes refunds. Cannot change roles or payment settings |
| Owner | Everything in their business |
| Platform team | No page inside the app. A super admin area is not built |

The database enforces this. The app hides pages for comfort only.

## Protections in place

| Topic | How |
|---|---|
| Separate businesses | Row level security on every table, tests with two businesses, one test for all tables |
| Prices and totals | Calculated in the database, never taken from the browser |
| Orders | Confirmed only when the team marks them paid; limits per connection and per store |
| Payments | The team checks its own payment app. No provider is connected, no card data is stored |
| Payment checks (0040) | A customer can only send a claim. Functions with a rights check and a row lock turn it into a payment, once. Payments and their history cannot be edited or deleted |
| Scripts | Browsers run only the scripts of our own build and contact only our own server and database (`vite.csp.js`) |
| Phone rights | Camera and microphone are refused for every page; location and alerts only after a tap |
| Phone alerts (0042) | Sent only to the alert services of the real browsers |
| Secrets | Only in the server settings. The browser has the public key |
| AI | Works with the person's own login, sends no customer or student names, changes nothing without a tap, has daily limits |
| Files | Type and size limits; staff photos, chat photos and payment screenshots are private |
| Activity log (0033) | Written by the database, readable by owner and admins only, cannot be edited, kept one year |
| Leaving | A person can delete their account and everything they own |

## Still to do

| Topic | Needed | Phase |
|---|---|---|
| Backups | Daily automatic backups before the first paying customer | before launch |
| Bots | A visitor check such as Cloudflare Turnstile on public forms | before a wide launch |
| AI input | Treat text typed by visitors as data, never as instructions | 9 |
| Modules | Refuse visitor functions of a module that is off | 4 |
| Suspension | A business state that stops public pages and new records but keeps data | 11 |
| Platform admin | Separate rights with second login step and its own log | 11 |
| Health records | Legal advice before any patient data is stored | not planned |

No certificate or legal compliance is claimed anywhere.

## Automation agents ("Hermes")

- An agent gets named tools, never database keys or free SQL.
- Each key belongs to one business, has a list of allowed tools and an end date, and can be switched off by the owner.
- Reading tools first. Writing tools need an idempotency key, so a repeated call does nothing twice.
- Money, deletion, messages to customers and access changes wait for a person's approval.
- Every call goes into the activity log, with the agent as the actor.
