-- The checkout names the ways to pay (0040), so the customer chooses eSewa, Khalti or a bank before ordering.
-- Only the names: the accounts and QR codes stay on the order's own page. Without this the checkout says "Pay now".
create or replace function public.payment_options(p_slug text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('cod', coalesce(s.cod_on, true), 'qr', coalesce(s.qr_on, false), 'orders', public.business_has_module(b.id, 'commerce.orders'), 'bot', public.business_has_module(b.id, 'commerce.bot'))
    || case when s.qr_on then jsonb_build_object('methods', (
         select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name) order by m.is_default desc, m.created_at), '[]'::jsonb)
         from public.payment_methods m where m.business_id = b.id and m.is_on)) else '{}'::jsonb end
  from public.businesses b
  join public.websites w on w.business_id = b.id and w.is_published
  left join public.payment_settings s on s.business_id = b.id
  where b.slug = p_slug
  limit 1;
$$;
