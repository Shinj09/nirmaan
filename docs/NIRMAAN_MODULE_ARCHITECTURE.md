# Module architecture

Status: the module list is built (Phase 2) and decides which pages show. Owners switch the optional modules in Settings (Phase 4, migration `0035`):
`commerce.orders`, `commerce.sizes`, `service.bookings` and `school.admissions`. The other school modules also decide what
parents see, so they are not switchable yet.

Only a change is stored (`business_modules`). `business_has_module()` gives the answer, and the functions visitors call use
it too. A module with open orders, bookings or applications cannot be switched off. Nothing is deleted.

## Two halves, one id

| Half | Holds | Why there |
|---|---|---|
| Database: `module_registry`, `module_dependencies`, `industry_modules`, `business_modules` | Module ids, what needs what, what an industry or business has | The database must be able to refuse |
| Code: `src/platform/registry.js` and `components/app/nav.js` | The same ids; label, icon, page address and search words | Belongs to the pages and is reviewed with them |

A test compares both lists, so a module cannot exist in one half only.

## Modules in today's app

| Id | Pages | Needs | Main tables |
|---|---|---|---|
| `core.team` | Settings | – | `memberships`, `business_invites` |
| `core.website` | Editor, AI builder, Share | – | `websites`, `website_versions` |
| `core.enquiries` | Enquiries | – | `enquiries` |
| `core.people` | People, Attendance | – | `people`, `attendance` |
| `core.customers` | Customers (not for schools) | – | `customers`; the rest is read from orders, bookings and enquiries |
| `core.activity` | Settings | – | `business_activity` |
| `commerce.items` | Menu / Products | – | `products` |
| `commerce.sizes` | Sizes and counted stock in Products | `commerce.items` | `product_variants`, `size_charts` |
| `commerce.orders` | Orders | `commerce.items` | `orders`, `order_items`, `payment_settings`, `payment_methods`, `payment_submissions`, `order_payments`, `payment_events` |
| `commerce.bot` | Chat on the website; off until switched on; shown when there are items to order or an open booking page | `commerce.items` | `bot_usage` (counts only) |
| `service.bookings` | Bookings | `core.people` | `booking_*`, `bookings` |
| `school.classes` | Classes | `core.people` | `classes`, `subjects` |
| `school.marks` | Marks | `school.classes` | `assessments`, `marks` |
| `school.notices` | Notices, Calendar | `school.classes` | `notices`, `school_events` |
| `school.fees` | Fees | `school.classes` | `fee_*` |
| `school.admissions` | Admissions | `school.classes` | `admission_*` |
| `school.family` | Messages, parent portal | `school.classes` | `guardian_*`, `chat_*` |

Next: `hotel.rooms` and `hotel.reservations`, then `restaurant.tables`, `restaurant.kitchen` and `commerce.counter`
(one POS shared by shops and restaurants, not two).

## Switching on and off

- Only the owner switches modules, through `set_module(business, module, on)`. The change goes into the activity log.
- On: refused if something it needs is off, and the message names it. Off: refused while another active module needs it.
- Off never deletes. Pages and visitor functions stop, the records stay, and switching on brings everything back.
- Public functions (`place_order`, `request_booking`, `submit_admission`) must check the module too. Hiding a page is not protection.
- Modules with sensitive records (fees, family, later health) ask for one more confirmation.

## What a module must bring

Id, needed modules, pages, roles that may use it, access rules on every table, database tests with two businesses,
activity events for sensitive changes, behaviour when switched off, and limits read from the shared usage settings.
