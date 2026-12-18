-- Trimming every price series in one statement takes longer than Supabase
-- allows, so the nightly sync failed. It now trims one range of products per
-- call. The cutoff moves a week at a time, so a series is rewritten weekly at
-- most instead of nearly every night.
drop function if exists thin_price_history();

create or replace function thin_price_history(p_from integer, p_to integer) returns integer as $$
declare
  cutoff date := date_trunc('week', current_date)::date - 90;
  changed integer;
begin
  -- Points older than the cutoff are kept one a week (Thursdays).
  update price_history h set (days, prices) = (
    select array_agg(p.d order by p.d), array_agg(p.v order by p.d)
    from unnest(h.days, h.prices) as p(d, v)
    where p.d >= cutoff or extract(isodow from p.d) = 4
  )
  where h.product_id between p_from and p_to
    and exists (select 1 from unnest(h.days) d where d < cutoff and extract(isodow from d) <> 4)
    -- never empty a series
    and exists (select 1 from unnest(h.days) d where d >= cutoff or extract(isodow from d) = 4);
  get diagnostics changed = row_count;
  return changed;
end;
$$ language plpgsql;

-- Only the sync may change prices.
revoke execute on function thin_price_history(integer, integer) from public, anon, authenticated;
grant execute on function thin_price_history(integer, integer) to service_role;
