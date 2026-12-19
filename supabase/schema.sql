-- ipheclan commerce schema
-- -----------------------------------------------------------------------------
-- Paste this whole file into the Supabase SQL editor and run it. It is safe to
-- run again: tables are "create if not exists", functions are replaced, and the
-- seed rows are only inserted when missing.
--
-- Everything lives in the schema "ipheclan" so it can share a project. Access
-- is server-side only: row level security is on for every table with NO
-- policies, and nothing is granted to the anon or authenticated roles. The app
-- talks to it with the service-role key, only through the functions below.
--
-- After running this once, add "ipheclan" to
--   Project Settings -> API -> Data API -> Exposed schemas
-- so the server can call the functions. Exposing it does not open it up: the
-- public roles still have no rights here.
-- -----------------------------------------------------------------------------

create schema if not exists ipheclan;

-- ---- tables -----------------------------------------------------------------

create table if not exists ipheclan.settings (
  id            int primary key default 1 check (id = 1),
  shop_visible  boolean not null default false,
  currency      text not null default 'NGN',
  -- [{ "country": "NG", "fee_minor": 0 }]
  delivery      jsonb not null default '[]'::jsonb
);

-- People allowed into the admin, added from Setup > Team. Their passwords live
-- in Supabase Auth; this table only says who may enter THIS site and as what.
create table if not exists ipheclan.team (
  email       text primary key check (email = lower(email)),
  role        text not null default 'door' check (role in ('owner', 'door')),
  created_at  timestamptz not null default now()
);

create table if not exists ipheclan.events (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  title        text not null,
  summary      text not null default '',
  description  text not null default '',
  starts_at    timestamptz,
  timezone     text not null default 'Africa/Lagos',
  venue        text,
  address      text,
  city         text,
  country      text,
  status       text not null default 'draft' check (status in ('draft', 'published')),
  client_todo  text,
  created_at   timestamptz not null default now()
);

create table if not exists ipheclan.products (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null check (kind in ('ticket', 'merch')),
  slug           text not null unique,
  name           text not null,
  description    text not null default '',
  price_minor    integer not null default 0 check (price_minor >= 0),
  currency       text not null default 'NGN',
  -- Units available right now. The check is the last line of defence against
  -- overselling: stock can never go below zero, whatever the code does.
  stock          integer not null default 0 check (stock >= 0),
  max_per_order  integer not null default 4 check (max_per_order > 0),
  status         text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  event_id       uuid references ipheclan.events (id),
  photos         jsonb not null default '[]'::jsonb,
  created_at     timestamptz not null default now()
);

create table if not exists ipheclan.variants (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references ipheclan.products (id) on delete cascade,
  name        text not null,
  stock       integer not null default 0 check (stock >= 0),
  sort_order  integer not null default 0
);

create table if not exists ipheclan.customers (
  id                 uuid primary key default gen_random_uuid(),
  email              text not null unique,
  name               text not null default '',
  phone              text not null default '',
  city               text not null default '',
  country            text not null default '',
  instagram          text not null default '',
  marketing_consent  boolean not null default false,
  consent_at         timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table if not exists ipheclan.orders (
  id              uuid primary key default gen_random_uuid(),
  number          text not null unique,
  status          text not null default 'pending'
                    check (status in ('pending', 'paid', 'expired', 'refunded')),
  customer_id     uuid not null references ipheclan.customers (id),
  event_id        uuid references ipheclan.events (id),
  currency        text not null,
  subtotal_minor  bigint not null check (subtotal_minor >= 0),
  delivery_minor  bigint not null default 0 check (delivery_minor >= 0),
  total_minor     bigint not null check (total_minor >= 0),
  shipping        jsonb,
  reserved_until  timestamptz not null,
  provider        text,
  provider_ref    text,
  payment_ref     text,
  refund_ref      text,
  paid_at         timestamptz,
  refunded_at     timestamptz,
  attention       text,
  ip_hash         text,
  created_at      timestamptz not null default now()
);

create table if not exists ipheclan.order_items (
  id                uuid primary key default gen_random_uuid(),
  order_id          uuid not null references ipheclan.orders (id) on delete cascade,
  position          integer not null default 0,
  product_id        uuid not null references ipheclan.products (id),
  variant_id        uuid references ipheclan.variants (id) on delete set null,
  kind              text not null check (kind in ('ticket', 'merch')),
  name              text not null,
  variant_name      text,
  unit_price_minor  integer not null check (unit_price_minor >= 0),
  quantity          integer not null check (quantity > 0)
);

create table if not exists ipheclan.tickets (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique,
  order_id       uuid not null references ipheclan.orders (id),
  event_id       uuid not null references ipheclan.events (id),
  product_id     uuid not null references ipheclan.products (id),
  holder_name    text not null,
  status         text not null default 'valid' check (status in ('valid', 'void')),
  checked_in_at  timestamptz,
  checked_in_by  text,
  created_at     timestamptz not null default now()
);

create table if not exists ipheclan.waitlist (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references ipheclan.products (id) on delete cascade,
  customer_id  uuid not null references ipheclan.customers (id),
  created_at   timestamptz not null default now(),
  unique (product_id, customer_id)
);
-- Set once the person has been told the item is in, so nobody is told twice.
alter table ipheclan.waitlist add column if not exists notified_at timestamptz;

create table if not exists ipheclan.payment_events (
  id            text primary key,
  provider      text not null,
  order_id      uuid,
  type          text not null,
  amount_minor  bigint,
  currency      text,
  outcome       text not null,
  created_at    timestamptz not null default now()
);

create index if not exists orders_pending_idx
  on ipheclan.orders (reserved_until) where status = 'pending';
create index if not exists orders_customer_idx on ipheclan.orders (customer_id);
create index if not exists orders_created_idx on ipheclan.orders (created_at desc);
create index if not exists order_items_order_idx on ipheclan.order_items (order_id);
create index if not exists tickets_order_idx on ipheclan.tickets (order_id);
create index if not exists tickets_event_idx on ipheclan.tickets (event_id);
create index if not exists variants_product_idx on ipheclan.variants (product_id);
create index if not exists products_event_idx on ipheclan.products (event_id);

-- ---- row level security: on everywhere, no policies -------------------------

alter table ipheclan.settings       enable row level security;
alter table ipheclan.team           enable row level security;
alter table ipheclan.events         enable row level security;
alter table ipheclan.products       enable row level security;
alter table ipheclan.variants       enable row level security;
alter table ipheclan.customers      enable row level security;
alter table ipheclan.orders         enable row level security;
alter table ipheclan.order_items    enable row level security;
alter table ipheclan.tickets        enable row level security;
alter table ipheclan.waitlist       enable row level security;
alter table ipheclan.payment_events enable row level security;

-- ---- json helpers -----------------------------------------------------------

create or replace function ipheclan.product_json(p ipheclan.products)
returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(p) || jsonb_build_object(
    'variants',
    coalesce(
      (select jsonb_agg(to_jsonb(v) order by v.sort_order, v.name)
         from ipheclan.variants v where v.product_id = p.id),
      '[]'::jsonb
    )
  );
$$;

create or replace function ipheclan.add_ons(p_order uuid)
returns text language sql stable set search_path = '' as $$
  select coalesce(
    string_agg(
      i.quantity || ' x ' || i.name || coalesce(' (' || i.variant_name || ')', ''),
      ', ' order by i.position
    ),
    ''
  )
  from ipheclan.order_items i
  where i.order_id = p_order and i.kind = 'merch';
$$;

create or replace function ipheclan.item_summary(p_order uuid)
returns text language sql stable set search_path = '' as $$
  select coalesce(
    string_agg(
      i.quantity || ' x ' || i.name || coalesce(' (' || i.variant_name || ')', ''),
      ', ' order by i.position
    ),
    ''
  )
  from ipheclan.order_items i
  where i.order_id = p_order;
$$;

create or replace function ipheclan.order_json(p_order uuid)
returns jsonb language sql stable set search_path = '' as $$
  select (to_jsonb(o) - 'ip_hash') || jsonb_build_object(
    'customer', to_jsonb(c),
    'items', coalesce(
      (select jsonb_agg(to_jsonb(i) order by i.position)
         from ipheclan.order_items i where i.order_id = o.id),
      '[]'::jsonb),
    'tickets', coalesce(
      (select jsonb_agg(to_jsonb(t) order by t.code)
         from ipheclan.tickets t where t.order_id = o.id),
      '[]'::jsonb)
  )
  from ipheclan.orders o
  join ipheclan.customers c on c.id = o.customer_id
  where o.id = p_order;
$$;

create or replace function ipheclan.ticket_json(p_code text)
returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(t) || jsonb_build_object(
    'product_name', p.name,
    'order_number', o.number,
    'order_status', o.status,
    'add_ons', ipheclan.add_ons(o.id),
    'event', to_jsonb(e)
  )
  from ipheclan.tickets t
  join ipheclan.orders o on o.id = t.order_id
  join ipheclan.products p on p.id = t.product_id
  join ipheclan.events e on e.id = t.event_id
  where t.code = p_code;
$$;

-- ---- stock ------------------------------------------------------------------

-- Hands an order's units back. Callers must have just moved the order out of a
-- stock-holding state inside the same transaction.
create or replace function ipheclan.release_stock(p_order uuid)
returns void language plpgsql set search_path = '' as $$
begin
  update ipheclan.variants v
     set stock = v.stock + i.qty
    from (select variant_id, sum(quantity)::int as qty
            from ipheclan.order_items
           where order_id = p_order and variant_id is not null
           group by variant_id) i
   where v.id = i.variant_id;

  update ipheclan.products p
     set stock = p.stock + i.qty
    from (select product_id, sum(quantity)::int as qty
            from ipheclan.order_items
           where order_id = p_order and variant_id is null
           group by product_id) i
   where p.id = i.product_id;
end;
$$;

-- Takes stock for one line, or raises. The single conditional UPDATE is what
-- makes overselling impossible: Postgres locks the row, and a second buyer
-- waiting on that lock re-checks "stock >= qty" against the new value.
--   IP001 = out of stock, IP002 = not for sale
create or replace function ipheclan.take_stock(p_product uuid, p_variant uuid, p_qty int)
returns void language plpgsql set search_path = '' as $$
begin
  if p_variant is not null then
    update ipheclan.variants
       set stock = stock - p_qty
     where id = p_variant and product_id = p_product and stock >= p_qty;
    if not found then
      if exists (select 1 from ipheclan.variants
                  where id = p_variant and product_id = p_product) then
        raise exception '%', p_product using errcode = 'IP001';
      end if;
      raise exception '%', p_product using errcode = 'IP002';
    end if;
  else
    if exists (select 1 from ipheclan.variants where product_id = p_product) then
      raise exception '%', p_product using errcode = 'IP002';
    end if;
    update ipheclan.products
       set stock = stock - p_qty
     where id = p_product and stock >= p_qty;
    if not found then
      raise exception '%', p_product using errcode = 'IP001';
    end if;
  end if;
end;
$$;

create or replace function ipheclan.upsert_customer(c jsonb, p_now timestamptz)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_id uuid;
  v_consent boolean := coalesce((c->>'marketing_consent')::boolean, false);
begin
  insert into ipheclan.customers as cu
    (email, name, phone, city, country, instagram,
     marketing_consent, consent_at, created_at, updated_at)
  values
    (lower(trim(c->>'email')),
     coalesce(c->>'name', ''), coalesce(c->>'phone', ''), coalesce(c->>'city', ''),
     coalesce(c->>'country', ''), coalesce(c->>'instagram', ''),
     v_consent, case when v_consent then p_now end, p_now, p_now)
  on conflict (email) do update set
    name       = coalesce(nullif(excluded.name, ''), cu.name),
    phone      = coalesce(nullif(excluded.phone, ''), cu.phone),
    city       = coalesce(nullif(excluded.city, ''), cu.city),
    country    = coalesce(nullif(excluded.country, ''), cu.country),
    instagram  = coalesce(nullif(excluded.instagram, ''), cu.instagram),
    -- Consent is only ever switched on here. Leaving the box unticked on a
    -- later order is not a withdrawal.
    consent_at = case when excluded.marketing_consent and not cu.marketing_consent
                      then excluded.consent_at else cu.consent_at end,
    marketing_consent = cu.marketing_consent or excluded.marketing_consent,
    updated_at = excluded.updated_at
  returning cu.id into v_id;
  return v_id;
end;
$$;

-- ---- money paths ------------------------------------------------------------

create or replace function ipheclan.expire_orders(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_now timestamptz := coalesce((payload->>'now')::timestamptz, now());
  r record;
  n int := 0;
begin
  for r in
    update ipheclan.orders
       set status = 'expired'
     where status = 'pending' and reserved_until <= v_now
    returning id
  loop
    perform ipheclan.release_stock(r.id);
    n := n + 1;
  end loop;
  return to_jsonb(n);
end;
$$;

create or replace function ipheclan.release_order(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_id uuid := (payload->>'order_id')::uuid;
begin
  update ipheclan.orders set status = 'expired'
   where id = v_id and status = 'pending';
  if found then
    perform ipheclan.release_stock(v_id);
  end if;
  return 'null'::jsonb;
end;
$$;

create or replace function ipheclan.create_order(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_now      timestamptz := coalesce((payload->>'now')::timestamptz, now());
  v_customer jsonb := payload->'customer';
  v_email    text := lower(trim(v_customer->>'email'));
  v_ip       text := nullif(payload->>'ip_hash', '');
  v_customer_id uuid;
  v_order_id uuid;
  v_state    text;
  v_msg      text;
  r record;
  p ipheclan.products;
begin
  perform ipheclan.expire_orders(jsonb_build_object('now', v_now));

  -- A buyer who starts again gives back whatever they were holding.
  for r in
    update ipheclan.orders o
       set status = 'expired'
      from ipheclan.customers c
     where c.id = o.customer_id and c.email = v_email and o.status = 'pending'
    returning o.id
  loop
    perform ipheclan.release_stock(r.id);
  end loop;

  if v_ip is not null and
     (select count(*) from ipheclan.orders
       where status = 'pending' and ip_hash = v_ip) >= 3 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  -- Take stock for every line. The inner block is a savepoint: if any line
  -- fails, the lines already taken are rolled back with it.
  begin
    for r in
      select (x->>'product_id')::uuid as pid,
             nullif(x->>'variant_id', '')::uuid as vid,
             sum((x->>'quantity')::int)::int as qty
        from jsonb_array_elements(payload->'lines') x
       group by 1, 2
       order by 1, 2            -- one lock order for everyone: no deadlocks
    loop
      select * into p from ipheclan.products where id = r.pid;
      if not found or p.status <> 'active' then
        raise exception '%', r.pid using errcode = 'IP002';
      end if;
      if p.kind = 'ticket' and not exists (
           select 1 from ipheclan.events e
            where e.id = p.event_id and e.status = 'published') then
        raise exception '%', r.pid using errcode = 'IP002';
      end if;
      perform ipheclan.take_stock(r.pid, r.vid, r.qty);
    end loop;
  exception
    when sqlstate 'IP001' or sqlstate 'IP002' then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
      return jsonb_build_object(
        'ok', false,
        'reason', case when v_state = 'IP001' then 'out_of_stock' else 'unavailable' end,
        'product_id', v_msg
      );
  end;

  v_customer_id := ipheclan.upsert_customer(v_customer, v_now);

  insert into ipheclan.orders
    (number, status, customer_id, event_id, currency, subtotal_minor,
     delivery_minor, total_minor, shipping, reserved_until, ip_hash, created_at)
  values
    (payload->>'number', 'pending', v_customer_id,
     nullif(payload->>'event_id', '')::uuid,
     payload->>'currency',
     (payload->>'subtotal_minor')::bigint,
     coalesce((payload->>'delivery_minor')::bigint, 0),
     (payload->>'total_minor')::bigint,
     case when jsonb_typeof(payload->'shipping') = 'object' then payload->'shipping' end,
     v_now + make_interval(mins => (payload->>'reserve_minutes')::int),
     v_ip, v_now)
  returning id into v_order_id;

  insert into ipheclan.order_items
    (order_id, position, product_id, variant_id, kind, name, variant_name,
     unit_price_minor, quantity)
  select v_order_id, (ord - 1)::int,
         (x->>'product_id')::uuid,
         nullif(x->>'variant_id', '')::uuid,
         x->>'kind', x->>'name', nullif(x->>'variant_name', ''),
         (x->>'unit_price_minor')::int, (x->>'quantity')::int
    from jsonb_array_elements(payload->'lines') with ordinality as l(x, ord);

  return jsonb_build_object('ok', true, 'order', ipheclan.order_json(v_order_id));
end;
$$;

create or replace function ipheclan.mark_order_paid(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_id    uuid := (payload->>'order_id')::uuid;
  v_ref   text := payload->>'payment_ref';
  v_codes jsonb := coalesce(payload->'ticket_codes', '[]'::jsonb);
  v_now   timestamptz := coalesce((payload->>'now')::timestamptz, now());
  o ipheclan.orders;
  r record;
  v_units int;
begin
  -- The row lock makes concurrent webhooks for one order queue up here.
  select * into o from ipheclan.orders where id = v_id for update;
  if not found then
    return jsonb_build_object('result', 'not_payable', 'order', null);
  end if;
  if o.status = 'paid' then
    return jsonb_build_object('result', 'already_paid', 'order', ipheclan.order_json(v_id));
  end if;
  if o.status = 'refunded' then
    return jsonb_build_object('result', 'not_payable', 'order', ipheclan.order_json(v_id));
  end if;

  if o.status = 'expired' then
    -- Paid after the hold lapsed. Take the stock again if it is still there.
    begin
      for r in
        select product_id, variant_id, sum(quantity)::int as qty
          from ipheclan.order_items where order_id = v_id
         group by 1, 2 order by 1, 2
      loop
        perform ipheclan.take_stock(r.product_id, r.variant_id, r.qty);
      end loop;
    exception
      when sqlstate 'IP001' or sqlstate 'IP002' then
        update ipheclan.orders set payment_ref = v_ref where id = v_id;
        return jsonb_build_object('result', 'sold_out', 'order', ipheclan.order_json(v_id));
    end;
  end if;

  select coalesce(sum(quantity), 0)::int into v_units
    from ipheclan.order_items where order_id = v_id and kind = 'ticket';
  if jsonb_array_length(v_codes) < v_units then
    raise exception 'not_enough_ticket_codes';
  end if;

  update ipheclan.orders
     set status = 'paid', paid_at = v_now, payment_ref = v_ref
   where id = v_id;

  insert into ipheclan.tickets
    (code, order_id, event_id, product_id, holder_name, created_at)
  select v_codes->>((row_number() over (order by i.position, g.n))::int - 1),
         v_id, coalesce(p.event_id, o.event_id), i.product_id, c.name, v_now
    from ipheclan.order_items i
    join ipheclan.products p on p.id = i.product_id
    join ipheclan.customers c on c.id = o.customer_id
    cross join lateral generate_series(1, i.quantity) as g(n)
   where i.order_id = v_id and i.kind = 'ticket';

  return jsonb_build_object('result', 'paid', 'order', ipheclan.order_json(v_id));
end;
$$;

create or replace function ipheclan.mark_order_refunded(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_id   uuid := (payload->>'order_id')::uuid;
  v_now  timestamptz := coalesce((payload->>'now')::timestamptz, now());
  v_note text := nullif(payload->>'note', '');
  o ipheclan.orders;
begin
  select * into o from ipheclan.orders where id = v_id for update;
  if not found then
    return jsonb_build_object('result', 'not_refundable', 'order', null);
  end if;
  if o.status = 'refunded' then
    return jsonb_build_object('result', 'already_refunded', 'order', ipheclan.order_json(v_id));
  end if;
  -- An expired order can be refunded only if money actually arrived for it.
  if o.status = 'pending' or (o.status = 'expired' and o.payment_ref is null) then
    return jsonb_build_object('result', 'not_refundable', 'order', ipheclan.order_json(v_id));
  end if;

  if o.status = 'paid' then
    perform ipheclan.release_stock(v_id);
    update ipheclan.tickets set status = 'void' where order_id = v_id;
  end if;

  update ipheclan.orders
     set status = 'refunded', refunded_at = v_now,
         refund_ref = payload->>'refund_ref',
         attention = coalesce(v_note, attention)
   where id = v_id;

  return jsonb_build_object('result', 'refunded', 'order', ipheclan.order_json(v_id));
end;
$$;

create or replace function ipheclan.check_in_ticket(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_code text := payload->>'code';
  v_now  timestamptz := coalesce((payload->>'now')::timestamptz, now());
  t ipheclan.tickets;
begin
  -- Only one caller can win this UPDATE for a given ticket.
  update ipheclan.tickets
     set checked_in_at = v_now, checked_in_by = payload->>'by'
   where code = v_code and status = 'valid' and checked_in_at is null;
  if found then
    return jsonb_build_object('result', 'ok', 'ticket', ipheclan.ticket_json(v_code));
  end if;

  select * into t from ipheclan.tickets where code = v_code;
  if not found then
    return jsonb_build_object('result', 'not_found', 'ticket', null);
  end if;
  return jsonb_build_object(
    'result', case when t.status = 'valid' then 'already' else 'void' end,
    'ticket', ipheclan.ticket_json(v_code)
  );
end;
$$;

create or replace function ipheclan.record_payment_event(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
begin
  insert into ipheclan.payment_events (id, provider, order_id, type, amount_minor, currency, outcome)
  values (payload->>'id', payload->>'provider',
          nullif(payload->>'order_id', '')::uuid, payload->>'type',
          (payload->>'amount_minor')::bigint, payload->>'currency', payload->>'outcome')
  on conflict (id) do nothing;
  return to_jsonb(found);
end;
$$;

create or replace function ipheclan.attach_checkout(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
begin
  update ipheclan.orders
     set provider = payload->>'provider', provider_ref = payload->>'provider_ref'
   where id = (payload->>'order_id')::uuid;
  return 'null'::jsonb;
end;
$$;

create or replace function ipheclan.flag_order(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
begin
  update ipheclan.orders
     set attention = nullif(payload->>'attention', '')
   where id = (payload->>'order_id')::uuid;
  return 'null'::jsonb;
end;
$$;

create or replace function ipheclan.join_waitlist(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_now timestamptz := coalesce((payload->>'now')::timestamptz, now());
  v_customer uuid;
begin
  v_customer := ipheclan.upsert_customer(payload->'customer', v_now);
  insert into ipheclan.waitlist (product_id, customer_id, created_at)
  values ((payload->>'product_id')::uuid, v_customer, v_now)
  on conflict (product_id, customer_id) do nothing;
  return to_jsonb(case when found then 'joined' else 'already' end);
end;
$$;

create or replace function ipheclan.list_waiting(payload jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'product_id', w.product_id, 'product_name', p.name,
           'email', c.email, 'name', c.name,
           'joined_at', w.created_at, 'notified_at', w.notified_at)
         order by w.created_at), '[]'::jsonb)
    from ipheclan.waitlist w
    join ipheclan.products p on p.id = w.product_id
    join ipheclan.customers c on c.id = w.customer_id
   where payload->>'product_id' is null
      or w.product_id = (payload->>'product_id')::uuid;
$$;

create or replace function ipheclan.mark_waitlist_notified(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_now timestamptz := coalesce((payload->>'now')::timestamptz, now());
  v_n int;
begin
  update ipheclan.waitlist w
     set notified_at = v_now
    from ipheclan.customers c
   where c.id = w.customer_id
     and w.product_id = (payload->>'product_id')::uuid
     and w.notified_at is null
     and lower(c.email) in (
       select lower(e) from jsonb_array_elements_text(coalesce(payload->'emails', '[]'::jsonb)) e);
  get diagnostics v_n = row_count;
  return to_jsonb(v_n);
end;
$$;

-- Bump with SCHEMA_VERSION in src/lib/commerce/repo/types.ts. The admin warns
-- when this is lower than the code expects.
create or replace function ipheclan.schema_version(payload jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select to_jsonb(3);
$$;

-- ---- reads ------------------------------------------------------------------

create or replace function ipheclan.get_order(payload jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select ipheclan.order_json((payload->>'id')::uuid);
$$;

create or replace function ipheclan.get_ticket(payload jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select ipheclan.ticket_json(payload->>'code');
$$;

create or replace function ipheclan.list_team(payload jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]'::jsonb) from ipheclan.team t;
$$;

create or replace function ipheclan.get_team_member(payload jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(t) from ipheclan.team t where t.email = lower(payload->>'email');
$$;

create or replace function ipheclan.save_team_member(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
begin
  insert into ipheclan.team (email, role)
  values (lower(payload->>'email'), coalesce(payload->>'role', 'door'))
  on conflict (email) do update set role = excluded.role;
  return ipheclan.get_team_member(payload);
end;
$$;

create or replace function ipheclan.remove_team_member(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
begin
  delete from ipheclan.team where email = lower(payload->>'email');
  return 'null'::jsonb;
end;
$$;

create or replace function ipheclan.get_settings(payload jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(s) - 'id' from ipheclan.settings s where s.id = 1;
$$;

create or replace function ipheclan.update_settings(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
begin
  insert into ipheclan.settings (id) values (1) on conflict (id) do nothing;
  update ipheclan.settings set
    shop_visible = coalesce((payload->>'shop_visible')::boolean, shop_visible),
    currency     = coalesce(payload->>'currency', currency),
    delivery     = case when jsonb_typeof(payload->'delivery') = 'array'
                        then payload->'delivery' else delivery end
  where id = 1;
  return ipheclan.get_settings('{}'::jsonb);
end;
$$;

create or replace function ipheclan.list_events(payload jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(e) order by e.starts_at nulls last, e.created_at), '[]'::jsonb)
    from ipheclan.events e
   where not coalesce((payload->>'published_only')::boolean, false)
      or e.status = 'published';
$$;

create or replace function ipheclan.get_event(payload jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(e) from ipheclan.events e
   where (payload ? 'id' and e.id = (payload->>'id')::uuid)
      or (payload ? 'slug' and e.slug = payload->>'slug')
   limit 1;
$$;

create or replace function ipheclan.save_event(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_id uuid := coalesce(nullif(payload->>'id', '')::uuid, gen_random_uuid());
begin
  insert into ipheclan.events as e
    (id, slug, title, summary, description, starts_at, timezone, venue, address,
     city, country, status, client_todo)
  values
    (v_id, payload->>'slug', payload->>'title',
     coalesce(payload->>'summary', ''), coalesce(payload->>'description', ''),
     nullif(payload->>'starts_at', '')::timestamptz,
     coalesce(nullif(payload->>'timezone', ''), 'Africa/Lagos'),
     nullif(payload->>'venue', ''), nullif(payload->>'address', ''),
     nullif(payload->>'city', ''), nullif(payload->>'country', ''),
     coalesce(payload->>'status', 'draft'), nullif(payload->>'client_todo', ''))
  on conflict (id) do update set
    slug = excluded.slug, title = excluded.title, summary = excluded.summary,
    description = excluded.description, starts_at = excluded.starts_at,
    timezone = excluded.timezone, venue = excluded.venue, address = excluded.address,
    city = excluded.city, country = excluded.country, status = excluded.status,
    client_todo = excluded.client_todo;
  return ipheclan.get_event(jsonb_build_object('id', v_id));
end;
$$;

create or replace function ipheclan.list_products(payload jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(ipheclan.product_json(p) order by p.created_at, p.name), '[]'::jsonb)
    from ipheclan.products p
   where (not (payload ? 'kind') or p.kind = payload->>'kind')
     and (not (payload ? 'event_id') or p.event_id = (payload->>'event_id')::uuid)
     and (not coalesce((payload->>'shop_only')::boolean, false)
          or (p.kind = 'merch' and p.event_id is null))
     and (not coalesce((payload->>'active_only')::boolean, false) or p.status = 'active');
$$;

create or replace function ipheclan.get_product(payload jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select ipheclan.product_json(p) from ipheclan.products p
   where (payload ? 'id' and p.id = (payload->>'id')::uuid)
      or (payload ? 'slug' and p.slug = payload->>'slug')
   limit 1;
$$;

create or replace function ipheclan.save_product(payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_id uuid := coalesce(nullif(payload->>'id', '')::uuid, gen_random_uuid());
  v_variants jsonb := coalesce(payload->'variants', '[]'::jsonb);
begin
  insert into ipheclan.products as p
    (id, kind, slug, name, description, price_minor, currency, stock,
     max_per_order, status, event_id, photos)
  values
    (v_id, payload->>'kind', payload->>'slug', payload->>'name',
     coalesce(payload->>'description', ''),
     (payload->>'price_minor')::int, payload->>'currency',
     coalesce((payload->>'stock')::int, 0),
     coalesce((payload->>'max_per_order')::int, 4),
     coalesce(payload->>'status', 'draft'),
     nullif(payload->>'event_id', '')::uuid,
     coalesce(payload->'photos', '[]'::jsonb))
  on conflict (id) do update set
    kind = excluded.kind, slug = excluded.slug, name = excluded.name,
    description = excluded.description, price_minor = excluded.price_minor,
    currency = excluded.currency, stock = excluded.stock,
    max_per_order = excluded.max_per_order, status = excluded.status,
    event_id = excluded.event_id, photos = excluded.photos;

  -- Sync sizes: drop the ones no longer listed, update the kept, add the new.
  delete from ipheclan.variants v
   where v.product_id = v_id
     and not exists (
       select 1 from jsonb_array_elements(v_variants) x
        where nullif(x->>'id', '')::uuid = v.id);

  update ipheclan.variants v
     set name = x.value->>'name', stock = (x.value->>'stock')::int,
         sort_order = (x.ord - 1)::int
    from jsonb_array_elements(v_variants) with ordinality as x(value, ord)
   where v.product_id = v_id and v.id = nullif(x.value->>'id', '')::uuid;

  insert into ipheclan.variants (product_id, name, stock, sort_order)
  select v_id, x.value->>'name', (x.value->>'stock')::int, (x.ord - 1)::int
    from jsonb_array_elements(v_variants) with ordinality as x(value, ord)
   where not exists (
     select 1 from ipheclan.variants v
      where v.product_id = v_id and v.id = nullif(x.value->>'id', '')::uuid);

  return ipheclan.get_product(jsonb_build_object('id', v_id));
end;
$$;

create or replace function ipheclan.list_orders(payload jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(j order by created_at desc), '[]'::jsonb)
  from (
    select (to_jsonb(o) - 'ip_hash') || jsonb_build_object(
             'customer_name', c.name,
             'customer_email', c.email,
             'item_summary', ipheclan.item_summary(o.id)) as j,
           o.created_at
      from ipheclan.orders o
      join ipheclan.customers c on c.id = o.customer_id
     where not coalesce((payload->>'attention_only')::boolean, false)
        or o.attention is not null
     order by o.created_at desc
     limit coalesce((payload->>'limit')::int, 50)
  ) s;
$$;

create or replace function ipheclan.list_guests(payload jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(j order by holder_name), '[]'::jsonb)
  from (
    select jsonb_build_object(
             'ticket_code', t.code,
             'holder_name', t.holder_name,
             'email', c.email,
             'phone', c.phone,
             'city', c.city,
             'instagram', c.instagram,
             'product_name', p.name,
             'event_id', t.event_id,
             'status', t.status,
             'checked_in_at', t.checked_in_at,
             'order_id', o.id,
             'order_number', o.number,
             'add_ons', ipheclan.add_ons(o.id)) as j,
           t.holder_name
      from ipheclan.tickets t
      join ipheclan.orders o on o.id = t.order_id
      join ipheclan.customers c on c.id = o.customer_id
      join ipheclan.products p on p.id = t.product_id
     where (not (payload ? 'event_id') or t.event_id = (payload->>'event_id')::uuid)
       and (coalesce(payload->>'q', '') = ''
            or position(lower(payload->>'q') in lower(
                 t.holder_name || ' ' || c.email || ' ' || c.phone || ' ' ||
                 t.code || ' ' || o.number)) > 0)
  ) s;
$$;

create or replace function ipheclan.list_fans(payload jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(j order by created_at desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
             'id', c.id, 'name', c.name, 'email', c.email, 'phone', c.phone,
             'city', c.city, 'country', c.country, 'instagram', c.instagram,
             'marketing_consent', c.marketing_consent, 'consent_at', c.consent_at,
             'source', case when b.n > 0 and w.waiting then 'both'
                            when b.n > 0 then 'buyer' else 'waitlist' end,
             'paid_orders', b.n,
             'waiting_for', (select coalesce(jsonb_agg(p.name order by p.name), '[]'::jsonb)
                               from ipheclan.waitlist wl
                               join ipheclan.products p on p.id = wl.product_id
                              where wl.customer_id = c.id),
             'created_at', c.created_at) as j,
           c.created_at
      from ipheclan.customers c
      cross join lateral (
        select count(*)::int as n from ipheclan.orders o
         where o.customer_id = c.id and o.status in ('paid', 'refunded')) b
      cross join lateral (
        select exists (select 1 from ipheclan.waitlist wl
                        where wl.customer_id = c.id) as waiting) w
     where b.n > 0 or w.waiting
  ) s;
$$;

create or replace function ipheclan.get_stats(payload jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'money_in', coalesce((
      select jsonb_agg(jsonb_build_object('currency', currency, 'amount_minor', amount))
        from (select currency, sum(total_minor) as amount
                from ipheclan.orders where status = 'paid' group by currency) m), '[]'::jsonb),
    'paid_orders', (select count(*) from ipheclan.orders where status = 'paid'),
    'tickets_sold', (select count(*) from ipheclan.tickets where status = 'valid'),
    'fans', jsonb_array_length(ipheclan.list_fans('{}'::jsonb)),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
               'event_id', e.id, 'title', e.title, 'status', e.status,
               'sold', (select count(*) from ipheclan.tickets t
                         where t.event_id = e.id and t.status = 'valid'),
               'checked_in', (select count(*) from ipheclan.tickets t
                               where t.event_id = e.id and t.status = 'valid'
                                 and t.checked_in_at is not null),
               'left', (select coalesce(sum(p.stock), 0) from ipheclan.products p
                         where p.event_id = e.id and p.kind = 'ticket'
                           and p.status = 'active'),
               'waitlist', (select count(*) from ipheclan.waitlist w
                              join ipheclan.products p on p.id = w.product_id
                             where p.event_id = e.id and p.kind = 'ticket'))
             order by e.starts_at nulls last, e.created_at)
        from ipheclan.events e), '[]'::jsonb)
  );
$$;

-- ---- privileges -------------------------------------------------------------
-- Functions are executable by PUBLIC by default in Postgres. Take that away,
-- then hand the schema to the service role only.

revoke all on schema ipheclan from public;
revoke all on all tables in schema ipheclan from public;
revoke execute on all functions in schema ipheclan from public;
alter default privileges in schema ipheclan revoke execute on functions from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on schema ipheclan from anon;
    revoke all on all tables in schema ipheclan from anon;
    revoke execute on all functions in schema ipheclan from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on schema ipheclan from authenticated;
    revoke all on all tables in schema ipheclan from authenticated;
    revoke execute on all functions in schema ipheclan from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema ipheclan to service_role;
    grant all on all tables in schema ipheclan to service_role;
    grant execute on all functions in schema ipheclan to service_role;
  end if;
end
$$;

-- ---- product photos ---------------------------------------------------------
-- A public-read bucket. Uploads only ever come from the server with the
-- service-role key, so no storage policies are needed.

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public)
    values ('ipheclan-products', 'ipheclan-products', true)
    on conflict (id) do nothing;
  end if;
end
$$;

-- ---- seed -------------------------------------------------------------------
-- One DRAFT, unpublished event. Nothing here is public, and the admin refuses
-- to publish it until the TODO-CLIENT note is cleared.

insert into ipheclan.settings (id) values (1) on conflict (id) do nothing;

insert into ipheclan.events (slug, title, city, country, status, client_todo)
values (
  'lagos-meet-and-greet',
  'Meet & Greet · Lagos',
  'Lagos', 'NG', 'draft',
  'TODO-CLIENT: confirm the date and start time (around 27 December), the venue and address, the ticket price, and the capacity (about 50).'
)
on conflict (slug) do nothing;

insert into ipheclan.products (kind, slug, name, price_minor, currency, stock, max_per_order, status, event_id)
select 'ticket', 'lagos-meet-and-greet-ticket', 'Meet & Greet ticket',
       0, 'NGN', 0, 2, 'draft', e.id
  from ipheclan.events e
 where e.slug = 'lagos-meet-and-greet'
on conflict (slug) do nothing;
