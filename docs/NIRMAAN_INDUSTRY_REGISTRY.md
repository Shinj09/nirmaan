# Industry registry

Status: the list is built (Phase 2): `src/platform/registry.js` in the app and four tables filled by migration `0034`.
Sign-up (Phase 3): the owner describes the business, `suggestType.js` reads the words, and only unclear texts go to the AI
(`ask-nirmaan`, one word back, same limits as the homepage helper). The owner confirms before anything is saved.

**Changing the list:** edit `registry.js`, then add a migration that contains the same list between `$registry$` marks and
fills in the businesses again. `registry.test.js` fails until both agree.

## Entry

```js
{
  id: "salon",                       // stored on the business by the database
  site: "store",                     // the kind of website, one of five
  words: "beauty|salon|barber",      // recognises older free text
  modules: ["core.people", "service.bookings"]
}
```

`optional` lists modules that start switched off. Sign-up offers the eight types of `FOCUS_TYPES`; other kinds are told
plainly that NIRMAAN is not ready for them.

## Status of each industry

| Industry | Status | What is true today |
|---|---|---|
| School, college | ready | Full school modules |
| Shop, clothing store, boutique | ready | Items, sizes, stock, orders. No counter sales (POS), barcode or purchasing |
| Beauty salon | ready | Bookings. Waiting for the first real salon trial |
| Restaurant, cafe | basic | Menu and online orders. No tables, kitchen screen or POS |
| Hotel, guesthouse, hostel | basic | Website, enquiries, items. No rooms or reservations |
| Coaching, training centre | hidden | School modules mostly fit. Existing businesses keep working |
| Professional services, consultancy | hidden | Website and enquiries only |
| Clinic, dental, physiotherapy | planned | Needs legal advice about patient records first |
| Pharmacy | planned | Needs a check of the rules for selling medicine online |
| Gym, spa | planned | Bookings fit. Memberships are missing |
| Construction, real estate | planned | Needs projects, units and tenants |
| Transport, logistics | planned | Needs vehicles, routes and dispatch |
| Manufacturing, agriculture, events | planned | Needs their own record types |
| Custom | planned | Shared modules only, chosen by the owner |

"Hidden" means not offered to new sign-ups (founder's decision, December 2026). The code stays.

## Choosing at sign-up

1. The owner describes the business and answers short questions: products or services, orders or bookings, staff, stock.
2. Aliases, then AI if they give no clear answer, suggest one id **from this list**. Anything else is refused by the server.
3. The owner sees the industry and modules and confirms or changes them. Nothing is switched on before that.
4. Manual choice is always there and works when AI is not available.
5. No match means "Custom", never the nearest wrong industry.

## Moving existing businesses

Done in `0034`: `businesses.industry_id` is always set by the database from `business_type`; what the app sends is ignored.
All 19 known types were compared before and after: same pages, same access. The two SQL word checks ask the same list.
