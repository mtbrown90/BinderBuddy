-- ============================================================
-- Our own copy of the card catalog, filled daily by
-- scripts/sync-catalog.mjs from TCGdex (cards) and TCGCSV (variations,
-- prices, promos). Replaces live pokemontcg.io calls, which stop working
-- on March 1, 2027. Cards that existed there keep the same ids here, so
-- collections and master sets don't need rewriting.
--
-- Readable by any signed-in user; written only by the sync (service role).
--
-- Run this once in the Supabase SQL editor.
-- ============================================================

create table catalog_sets (
    id            text primary key,
    name          text not null,
    series        text,
    release_date  date,
    printed_total integer,
    total         integer,
    logo_url      text,
    symbol_url    text,
    updated_at    timestamptz not null default now()
);

create table catalog_cards (
    id           text primary key,
    set_id       text not null references catalog_sets(id) on delete cascade,
    name         text not null,
    number       text,
    rarity       text,
    artist       text,
    types        text[] not null default '{}',
    supertype    text,
    image_small  text,
    image_large  text,
    tcgplayer_id integer,
    -- [{"label": "Reverse Holo", "marketPrice": 1.23}, ...]
    variations   jsonb not null default '[]',
    -- pattern, holo, stamp and exclusive copies, for a "hide variants" filter
    is_variant   boolean not null default false,
    updated_at   timestamptz not null default now()
);

create index idx_catalog_cards_set on catalog_cards(set_id);
create index idx_catalog_cards_name on catalog_cards(lower(name));
create index idx_catalog_cards_artist on catalog_cards(lower(artist));
create index idx_catalog_cards_types on catalog_cards using gin(types);

alter table catalog_sets enable row level security;
alter table catalog_cards enable row level security;

create policy "read catalog sets" on catalog_sets for select to authenticated using (true);
create policy "read catalog cards" on catalog_cards for select to authenticated using (true);

-- Sealed products (boxes, packs, tins) from TCGCSV.
create table catalog_sealed (
    product_id   integer primary key,
    set_id       text references catalog_sets(id) on delete set null,
    name         text not null,
    image        text,
    market_price numeric(10,2),
    updated_at   timestamptz not null default now()
);

-- One row per product and print label, holding the whole price series in two
-- parallel arrays (compact enough for the free tier). Daily points for the
-- last 90 days, weekly (Thursdays) before that.
create table price_history (
    product_id integer not null,
    label      text not null,
    days       date[] not null,
    prices     real[] not null,
    primary key (product_id, label)
);

alter table catalog_sealed enable row level security;
alter table price_history enable row level security;
create policy "read catalog sealed" on catalog_sealed for select to authenticated using (true);
create policy "read price history" on price_history for select to authenticated using (true);

-- Adds one day's prices: p_rows is [{"id": 123, "label": "Normal", "price": 1.5}].
-- Safe to run twice for the same day.
create function append_prices(p_day date, p_rows jsonb) returns void as $$
  insert into price_history (product_id, label, days, prices)
  select (r->>'id')::integer, r->>'label', array[p_day], array[(r->>'price')::real]
  from jsonb_array_elements(p_rows) r
  on conflict (product_id, label) do update
    set days = price_history.days || excluded.days,
        prices = price_history.prices || excluded.prices
    where price_history.days[cardinality(price_history.days)] < p_day;
$$ language sql;

-- Thins points older than 90 days down to one a week.
create function thin_price_history() returns void as $$
  update price_history h set (days, prices) = (
    select array_agg(p.d order by p.d), array_agg(p.v order by p.d)
    from unnest(h.days, h.prices) as p(d, v)
    where p.d >= current_date - 90 or extract(isodow from p.d) = 4
  )
  where exists (
    select 1 from unnest(h.days) d where d < current_date - 90 and extract(isodow from d) <> 4
  )
  -- never empty a series
  and exists (
    select 1 from unnest(h.days) d where d >= current_date - 90 or extract(isodow from d) = 4
  );
$$ language sql;

-- Only the sync may change prices.
revoke execute on function append_prices(date, jsonb) from public, anon, authenticated;
revoke execute on function thin_price_history() from public, anon, authenticated;
grant execute on function append_prices(date, jsonb) to service_role;
grant execute on function thin_price_history() to service_role;
