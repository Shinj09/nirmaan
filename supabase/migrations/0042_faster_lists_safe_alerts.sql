-- 1. Faster lists. The member check ran once for every row; now it runs once for the whole question, as 0029 did
--    for orders. The same people see the same rows.
alter policy enquiries_select on public.enquiries using (business_id in (select public.my_business_ids()));
alter policy bookings_select on public.bookings using (business_id in (select public.my_business_ids()));
alter policy websites_select on public.websites using (business_id in (select public.my_business_ids()));

-- 2. The server sends phone alerts to the address a browser gave. Only the alert services of the real browsers are
--    accepted, so nobody can make the server call an address of their own choice.
--    "not valid": devices saved before this stay as they are, every new one is checked.
alter table public.push_subscriptions drop constraint if exists push_subscriptions_service_check;
alter table public.push_subscriptions add constraint push_subscriptions_service_check check (
  endpoint ~ '^https://([a-z0-9-]+\.)*(googleapis\.com|google\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/'
) not valid;
