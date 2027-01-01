# Security checklist

The protections themselves are described in [NIRMAAN_SECURITY_ARCHITECTURE.md](NIRMAAN_SECURITY_ARCHITECTURE.md).

Before each release:

- [ ] Every new table has row level security, and a test that another business cannot read or change it
- [ ] Every new `security definer` function sets `search_path` and checks who is asking
- [ ] Functions that visitors can call check lengths and have a limit per person and per business
- [ ] Prices, totals, roles and payment states come from the database, never from the browser
- [ ] No secret in the code, the browser or the logs. `.env.example` holds names only
- [ ] `npm audit` shows nothing open
- [ ] `npm run check` and `npm run test:db` pass
