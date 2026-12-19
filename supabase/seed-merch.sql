-- Optional, and safe to paste more than once. Run it AFTER schema.sql.
--
-- Puts the two T-shirt designs on the shop's shelf with their pictures, a
-- starting price (in kobo) and no stock. Each shows as "Out of stock" until the
-- admin sets sizes, price and count under Shop. The shop stays hidden from the
-- public until its switch is turned on. Touches the ipheclan schema only.
-- Mirrors SHELF in src/lib/commerce/seed.ts.

insert into ipheclan.products (kind, slug, name, description, price_minor, currency, stock, max_per_order, status, photos)
values
  ('merch', 'clan-tee',    'Dice Tee',    'Oversized T-shirt. Dice print on the back, marks on both sleeves.', 2500000, 'NGN', 0, 2, 'active', '["/merch/tee-dice-back.webp","/merch/tee-dice-front.webp"]'),
  ('merch', 'misfits-tee', 'Misfits Tee', 'Oversized T-shirt. Misfits script on the back, mark on the chest.', 2500000, 'NGN', 0, 2, 'active', '["/merch/tee-misfits-back.webp","/merch/tee-misfits-front.webp"]')
on conflict (slug) do nothing;

insert into ipheclan.variants (product_id, name, stock, sort_order)
select p.id, s.name, 0, s.ord
  from ipheclan.products p
 cross join (values ('S', 0), ('M', 1), ('L', 2), ('XL', 3)) as s(name, ord)
 where p.slug in ('clan-tee', 'misfits-tee')
   and not exists (select 1 from ipheclan.variants v where v.product_id = p.id);
