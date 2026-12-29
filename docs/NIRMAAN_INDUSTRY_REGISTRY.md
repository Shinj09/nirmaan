# Industry registry

Status: design for Phase 2. **Not built yet.** Today the type is free text (see the architecture file, section 3).

## Entry

```js
{
  id: "salon",                       // stored on the business, never changed later
  group: "wellness",
  label: "Beauty salon",
  aliases: ["parlour", "barber"],    // only to suggest an answer, never to decide access
  modules: ["bookings", "people"],   // switched on at the start
  optional: ["items", "orders"],     // offered to the owner
  website: { action: "Book now", sections: ["services", "team", "hours"] },
  words: { items: "Services" },
  status: "ready"                    // ready | basic | planned
}
```

Only `ready` and `basic` are offered at sign-up. `basic` says plainly what is missing.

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

A new column `industry_id`, filled once from `business_type` by the same rules as today, so no page changes for anyone.
The free text stays as the owner's own description. The two SQL word checks then read `industry_id`.
