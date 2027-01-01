# NIRMAAN OS

Websites, orders, bookings, payments, fees and bookkeeping in one place, made for small businesses and schools in Nepal.
One app serves many businesses, and the database keeps each of them apart.

Live: https://nirmaan.ayushjung09.workers.dev

## What it does

- A website for each business, with products, search, a cart, bookings and enquiries
- Orders that count only after the business has checked the payment (eSewa, Khalti or bank transfer)
- Salon bookings with free times, school admissions, attendance, marks, fees, notices and chats with parents
- Sales, expenses, journals, ledgers and reports
- Installs on a phone from the browser, with alerts for new orders

## Built with

React 19, Vite, Tailwind CSS, Supabase (PostgreSQL with row level security, Edge Functions) and Cloudflare Workers.

## Run it on your computer

You need Node.js 24 and Docker Desktop.

```
npm install
npx supabase start
npm run dev
```

Copy `.env.example` to `.env` first and fill in the address and public key that `npx supabase start` prints.

## Checks

| What | Command |
|---|---|
| Code style, types, app tests and build | `npm run check` |
| Database and access rules (local copy only) | `npm run test:db` |

Both run on GitHub for every pull request.

## Read more

- [Development guide](docs/DEVELOPMENT_GUIDE.md)
- [Architecture](docs/NIRMAAN_UNIVERSAL_ARCHITECTURE.md)
- [Database](docs/NIRMAAN_DATABASE_ARCHITECTURE.md)
- [Security](docs/NIRMAAN_SECURITY_ARCHITECTURE.md)
