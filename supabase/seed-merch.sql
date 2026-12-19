-- Optional, and safe to paste more than once. Run it AFTER schema.sql.
--
-- Puts the six merch items on the shop's shelves as placeholders: a starting
-- price (in kobo), no stock, no photo. Each shows as "Out of stock" until the
-- admin sets its photo, sizes, price and count under Setup. The shop stays hidden from the
-- public until its switch is turned on. Touches the ipheclan schema only.
-- Mirrors SHELF in src/lib/commerce/seed.ts.

insert into ipheclan.products (kind, slug, name, description, price_minor, currency, stock, max_per_order, status)
values
  ('merch', 'clan-tee',         'Clan Tee',         'Oversized T-shirt.', 2500000, 'NGN', 0, 2, 'active'),
  ('merch', 'clan-wristband',   'Clan Wristband',   '',                   250000, 'NGN', 0, 4, 'active'),
  ('merch', 'sticker-pack',     'Sticker Pack',     '',                   300000, 'NGN', 0, 4, 'active'),
  ('merch', 'signed-photocard', 'Signed Photocard', 'Signed by Iphe.',    600000, 'NGN', 0, 2, 'active'),
  ('merch', 'clan-tote',        'Clan Tote Bag',    '',                   1200000, 'NGN', 0, 2, 'active'),
  ('merch', 'clan-keyholder',   'Clan Keyholder',   '',                   400000, 'NGN', 0, 4, 'active')
on conflict (slug) do nothing;

insert into ipheclan.variants (product_id, name, stock, sort_order)
select p.id, s.name, 0, s.ord
  from ipheclan.products p
 cross join (values ('S', 0), ('M', 1), ('L', 2), ('XL', 3)) as s(name, ord)
 where p.slug = 'clan-tee'
   and not exists (select 1 from ipheclan.variants v where v.product_id = p.id);
