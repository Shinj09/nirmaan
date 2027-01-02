# Development log

Newest first. One entry per finished phase; details are in the pull requests.

## 2 January 2027: clearer glass

- Only for people who have "Glass panels" switched on in Customise. Switched off, surfaces stay solid as before.
- The Dock, side menu, phone bars, top bar, search panel and cards let more through and have a bright upper edge. There is more colour behind them, in the person's own colour style.
- Dark glass also dims what is behind it (`--glass-dim`), so it can be clearer while white text stays readable.
- Cards on a page have no blur: their background is soft and still, so a blur would look the same and cost time. The stronger blur is only for computers.
- Text contrast was measured in all eight colour styles, light and dark.

## 2 January 2027: part payments

- A table or a counter sale can be paid in part: the amount now in cash or by QR/bank, the rest on credit under a name.
- `0045_part_payments.sql`. It stays one sale (`paid_now`, `paid_method`). `money_in` gives two rows for it, so analytics and the books split cash, bank and credit, while the dishes count once.
- Payments has "Counter and tables" for the owner and admins: whole payments, first parts, and credit that was paid back, with what is still open.
- Analytics shows "Received" beside "Sold" when there is credit. Received = sold, less what is on credit, plus credit that was paid back in the period.
- Not split: one part in cash and another by QR at the same moment. Take the first now and write the second under "Who owes you".
- `0045` is applied to the live database. Its first try stopped and undid itself: two live functions are stored with Windows line endings. Updates that search inside a function must search within one line.

## 2 January 2027: restaurant tables and who owes money

- Restaurants have "Tables" on the Orders page. The owner types how many there are. Staff open a table, add from the menu, and close it as paid or on credit with a name. Hotels can switch it on in Settings.
- `0044_restaurant_tables.sql`. A closed table becomes a walk-in sale through `record_sale`, so best sellers, sizes in stock and the books follow. The bill's id is the sale's id: a second tap makes no second sale.
- Names and prices come from the menu on the server. A total that changed meanwhile is refused. Food taken off a bill later, or by someone else, is in the activity log.
- Analytics has "Who owes you": name, phone, amount, and money paid back, also in parts. It moves from "Customers owe you" to cash or bank and is never counted as a second sale. Taken back in the journal, the debt is open again. Counter sales that are paid later now ask for the name too.
- Fixed on phones: pages under More (Analytics, Menu, Customers, Settings) could slide sideways and lose the bottom bar, because the waiting tabs made them wider.
- Not built: printed bills, kitchen tickets, moving or splitting a table. Two phones see each other's changes after up to 8 seconds.
- `0044` is applied to the live database (2 January 2027, with `0042` and `0043`). This app version follows when it is merged.

## 2 January 2027: lists and menus from photos

- Menu and Products have "From a photo" (it was hidden in the AI builder). Each line of a menu becomes its own item. The assistant also takes a photo of a whole menu.
- Schools: student lists, staff, marks, attendance, and teachers with their subjects from a routine. The AI copies, a person checks every line, and only the ticked lines are used.
- `0043_school_list_photos.sql`: the switch `school.photos`, off until the owner agrees in Settings, and `claim_list_photo`, which checks the person, the switch and 60 photos a day.
- This changes an earlier rule: children's names never went to an AI. Now they do when they are on such a photo and the owner agreed. The photo is not stored, and the school's own list is not sent: names are matched on the device. The privacy page says so.
- Live since 2 January 2027. The reading itself is not tested with real pages and the real AI.

## 29 December 2026: payment verification

- `0040_payment_verification.sql`. Extends orders and pay first (0025, 0032). Order status and payment status are now two things.
- The owner adds several ways to pay: eSewa, Khalti, bank, QR or own instructions. Before there was one QR.
- The customer sends a transaction number, amount, note and screenshot. That is only a claim: it confirms nothing and is no sale.
- New page Payments: confirm (all or a part), reject with a reason, ask on WhatsApp, history. A second tap counts nothing twice.
- Part payments, the rest in cash, and refunds. The books and analytics count each payment once and a refund as money out.
- The owner can keep confirming to themselves and the admins. Only they write refunds.
- Money back on a settled order makes it cheaper; a deposit given back is to pay again. A cancelled order keeps its money in the books until the refund is written down.
- A rejected payment gives the customer 48 hours to send the right details. While a payment is open, items and refunds wait.
- WhatsApp orders count on the Orders badge, in the bell and in the sound alert. Unpaid "pay first" orders stay silent.
- Two reviews of the finished work found about 50 problems; each one is fixed, most with a test. Tried in a real browser and over HTTP on the local copy.
- Screenshots that were uploaded but never sent as a payment are not cleaned up yet.
- No eSewa, Khalti or bank API is used, so nothing is verified by itself. That needs a merchant account per business.
- Not built: branches (NIRMAAN has none yet). Bookings and school fees keep their own flows.
- Not live yet: `0040` must be applied before this app version, and `notify-enquiry`, `shop-bot` and `ask-nirmaan` must be deployed after it.

## 29 December 2026: the app no longer goes blank after an update

- Cause: an app left open during an update asked for a page file that no longer existed. The server answered with the home page, marked "keep for a year", and nothing caught the error, so the whole screen went blank. That browser could stay broken after the server was fine.
- `worker/index.js`: a missing file under `/assets/` now gets a real "not found" that nobody may keep. Opening pages works as before and does not run the worker.
- `PageGuard`: when one page fails, only that page shows a message with a "Load it again" button, which also replaces wrongly kept files. The menu keeps working.
- A page downloaded ahead of time that fails no longer reloads the app. On a slow connection a tap shows a spinner at once. Layers that are closing no longer take taps.
- Tested in a real browser with a removed file: the old version stayed blank, the new one recovered.
- Load test on the local copy, 200,000 orders and 1,000 users in 40 seconds: 0 failed; websites 95% under 20 ms, analytics for a year 95% under 180 ms. The live plan's limits are not measured by this.
- More indexes on `order_items` were tried with 300,000 lines and made no difference, so none were added.

## 29 December 2026: a photo of the day book

- The owner or an admin sends the assistant a photo of a day book page. The AI copies the lines, the owner checks them, and only the ticked lines are saved.
- Lines start unticked when they are hard to read, have no clear date, or match an entry of the same day and amount. The totals written on the page are compared with the lines.
- Not for schools: their day books hold children's names, which never go to an AI. The photo is not stored.
- No migration. The `assistant` function must be deployed again.
- The reading itself is not tested yet with a real page and the real AI.

## 29 December 2026: analytics, walk-in sales and books

- `/analytics` for the owner and admins of every kind of business: money in, best sellers, days, hours, how it was paid, new and returning customers. In the same place: journal, ledger, profit and loss, balance sheet, trial balance, Excel files and checks for an accountant.
- `/sales` for the whole team, not in schools: walk-in sales with items, counted stock and "pays later".
- Migration `0039`. The books read orders, bookings, fees and sales and never change them. Entries are taken back, never erased. A period can be closed for good by the owner.
- Decisions: money counts when it was received; no VAT; not tax invoices; the app does not call anything "audited".
- Guesses in the books: a finished booking, and an order agreed on WhatsApp, count as cash. The owner can move money between cash and bank.
- Local test with 20,000 orders: analytics for a year 0.15 seconds, opening the books again 0.1 seconds. The first opening writes 3,000 entries at a time.
- Live since 29 December 2026, with `0039`.

## 29 December 2026: fewer waits

Each question to the database takes about 170 ms from Nepal, so the work was to ask fewer questions one after another.

- Dashboard: starts with the business remembered on this device and checks it at the same time. Local test with 170 ms added per call: numbers on screen after about 310 ms instead of 540 ms. Logging out removes the copy.
- Menu pages: their code downloads quietly after the dashboard opens, not on slow connections or when the phone saves data.
- Websites: booking and business details are asked together with the items, and the main font starts downloading at once.
- Fixed: a failed connection no longer replaces an open or remembered business with the "create your business" screen.

## 29 December 2026: security and bug check before the first users

- Live, read-only: every table refuses a visitor without a login, no files can be listed, and every privileged database function has a fixed search path. No known weak packages, and no keys in the repository's history.
- Local: the owner of one business tried to read and delete in all tables, and to call every action, of another business. Nothing came through.
- Fixed: pages can no longer be shown inside another website, plus other standard protections (`public/_headers`).
- Sign-up and log-in explain email confirmation, so that it can be switched on.
- Every dashboard page opened in seven kinds of business at phone size: no crash. Fixed: the AI builder was slightly too wide.
- Open: email confirmation is still off, and there is no check against robots at sign-up.

## 29 December 2026: a whole salon, played through as owner and customer

- On a local copy: sign-up, services, hours, items, publishing, an order up to "delivered", a booking up to "confirmed", and the customer list. Every step worked.
- Fixed: the overview showed a salon no booking requests, only a small badge in the menu. It now has its own card, and the set-up list includes opening online booking.
- Fixed: every business read "menu items" and "for tables". The overview now uses the words of the business type.
- Fixed: orders not agreed or paid yet were easy to miss, on the overview and under "Active" on the orders page.
- Fixed: after publishing, Settings still said that the website was not published.

## 29 December 2026: a second try for the chat bot

- Measured on the live bot: the function and the database take about 0.3 seconds. The AI took 1 to 6 seconds for the same question, and one of five tries failed.
- `_shared/second-try.ts`: when there is no answer after 2.5 seconds, or the call fails, the AI is asked once more and the first good answer wins. Never more than two calls, and none again after a used-up limit or a wrong key.
- The log now names the reason of a failed attempt, never the visitor's words.
- No database change. Needs `shop-bot` deployed again.

## 29 December 2026: the chat bot's script and unknown services

- The second try with the real AI showed two faults: a question in Devanagari got an answer in English letters, and a service that is not listed was called "not offered".
- The AI now sees examples only in the visitor's own script. An empty list tells it to say "I do not know".
- No database change. Needs `shop-bot` deployed again, then the same questions once more.

## 29 December 2026: the chat bot's language and tone

- First try with the real AI, six made-up messages: 1.3 to 1.8 seconds, nothing invented. But Nepali in English letters was answered in English, and the bot recited its rules.
- Code now recognises the language (`languageOf`) and tells the AI. Our own sentences exist in English, Nepali and Nepali in English letters.
- The instructions ask for a friendly shopkeeper's tone, with examples that hold no prices.
- No database change. Needs `shop-bot` deployed again, then a new try with the real AI, carts and sizes included.

## 29 December 2026: the chat bot for salons

- The bot also knows the services on an open booking page and shows a "Book a time" button. It does not book, and does not know which times are free.
- It works without online orders when booking is open (`0038_bot_services.sql`).
- Settings says what is missing when the bot is on but visitors cannot see it: `src/lib/botGap.js`.
- Fixed: older salon websites without a stored kind never showed the booking bar.
- Fixed: with an empty cart the price check let "Rs. 0" through.
- Needs `0038`, then `shop-bot` deployed again. Not tried with the real AI yet.

## 29 December 2026: Phase 9a, a chat bot that prepares orders

- `commerce.bot`, off until the owner switches it on: visitors chat on the website, and the bot fills the usual cart. Checkout, stock, payment and the shop's confirmation are unchanged; the bot cannot order.
- `supabase/functions/shop-bot` and `_shared/order-bot.ts`: the AI gets a numbered list and answers with numbers. Code drops unknown items, sold-out sizes, false prices, discounts and links.
- Phone numbers and email addresses are removed before the text goes to the AI. A typed name or street address is not recognised. Chats are not stored.
- `0037_chat_bot.sql`: limits per visitor (30 an hour), shop (300 a day) and in all (1,500 a day), adjustable without a new deploy; `SHOP_BOT_ENABLED=false` stops every bot.
- Tested with a stand-in for the AI. How well the real one understands Nepali and mixed messages is not tested yet.
- Not included: WhatsApp, Instagram, Messenger, TikTok, voice, bookings by chat, and a list of chats for the owner.

## 29 December 2026: Phase 6a, customers

- Customers page for the owner and admins: everyone who ordered, booked or wrote, joined by phone number, with history, money and notes.
- `0036_customers.sql`: only names, emails, notes and walk-in customers are stored. The rest is read from the records.
- Unpaid, unchecked and cancelled orders make no customer, so fake orders stay out. Schools have no customer list.
- Speed, local copy: 0.08 s for the list with 20,000 orders, 3,000 bookings and 3,000 enquiries.
- Limit: a family that shares one phone number shows as one customer.
- Not live yet: needs `0036`. Tasks and suppliers are not built.

## 29 December 2026: Phase 5, the website follows the switches

- `src/platform/sitePromises.js` finds words that promise online orders, booking or admissions while that part is off.
- New websites start without such a promise, and the AI builder is told what is off. The owner may still ask for the words.
- Existing websites are never changed: Settings and the design checks name the words and link to the editor.
- The share page and QR poster say "Scan to order" only when online orders are on. Schools had this wrong before.
- Not tested: what the AI writes with the new instruction, because the local copy has no AI key.
- `0033` to `0035` and the functions of phases 1 to 4 are live.

## 29 December 2026: Phases 3 and 4, sign-up suggestion and module switches

- Sign-up has two steps: describe the business, then confirm the suggested type and what is switched on. Nothing is saved before.
- Settings, "What you use": the owner switches online orders, sizes and stock, online booking or online admissions.
- `0035_module_switches.sql` enforces it: visitors' orders, bookings and applications are refused when the module is off.
- Not live yet: needs `0033` to `0035` and a new `ask-nirmaan`. The app also works before that, without the switches.
- Not tested: the AI's own answer, because the local copy has no AI key.

## 29 December 2026: Phase 2, industry and module lists

- `src/platform/registry.js` and `0034_industry_registry.sql` hold the same list of 10 industries and 13 modules. A test compares them.
- The database stores the industry of every business. Pages, menu, alerts and red numbers ask for a module, not for words.
- Compared for all 19 known types, owner and staff: nobody gains or loses a page.
- Not live yet: `0034` must be applied. The app also works before that, by the words, as until now.

## 29 December 2026: Phase 1b, several businesses

- People who belong to several businesses can switch. Accepting an invite opens the new business.
- Fixed: Editor, Orders and Share chose a business by themselves, without a fixed order, so they could show another one than the menu.
- Phone alerts open the right business. The functions `notify-enquiry` and `send-reminders` must be deployed for this.

## 29 December 2026: Phase 0 and Phase 1

- Audit written: six `NIRMAAN_*.md` files in this folder.
- `0033_activity_log.sql`: the database notes team, payment, profile and website changes, deleted orders and voided fee receipts. Shown in Settings to the owner and admins.
- `27_boundaries.test.sql`: one test for the access rules of every table and public function. Checked that it fails for a table without rules.
- Not live yet: the migration must be applied to the live database.
