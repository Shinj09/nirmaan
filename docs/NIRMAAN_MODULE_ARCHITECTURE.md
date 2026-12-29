# Module architecture

Status: design for Phases 2 and 4. **Not built yet.** Today the navigation code decides which pages a business sees.

## Two halves, one id

| Half | Holds | Why there |
|---|---|---|
| Database: `module_registry`, `module_dependencies`, `business_modules` | Module ids, what needs what, what each business has on | The database must be able to refuse |
| Code: `src/platform/modules.js` | Label, icon, page addresses, search words, website sections, dashboard cards | Belongs to the pages and is reviewed with them |

A test compares both lists, so a module cannot exist in one half only.

## Modules in today's app

| Id | Pages | Needs | Main tables |
|---|---|---|---|
| `core.team` | Settings | – | `memberships`, `business_invites` |
| `core.website` | Editor, AI builder, Share | – | `websites`, `website_versions` |
| `core.enquiries` | Enquiries | – | `enquiries` |
| `core.people` | People, Attendance | – | `people`, `attendance` |
| `core.activity` | Settings | – | `business_activity` |
| `commerce.items` | Menu / Products | – | `products`, `product_variants`, `size_charts` |
| `commerce.orders` | Orders | `commerce.items` | `orders`, `order_items`, `payment_settings` |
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
