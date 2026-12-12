-- ============================================================
-- Binder planner: saved page layouts.
--
-- There is deliberately no insert policy. Creating a binder goes through a
-- server action that checks the account's binder allowance and inserts
-- with the service role, so the limit can't be skipped from the browser.
--
-- Run this once in the Supabase SQL editor.
-- ============================================================

create table binders (
    id         uuid primary key default gen_random_uuid(),
    user_id    uuid not null references auth.users(id) on delete cascade,
    name       text not null check (char_length(name) between 1 and 60),
    pockets    integer not null check (pockets in (4, 9, 12, 16)),
    pages      integer not null default 1 check (pages between 1 and 100),
    -- {"<position>": {"id", "name", "set", "image"}} where position counts
    -- pockets from the first one on page 1
    slots      jsonb not null default '{}',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index idx_binders_user on binders(user_id);

alter table binders enable row level security;
create policy "read own binders" on binders for select using (auth.uid() = user_id);
create policy "update own binders" on binders for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "delete own binders" on binders for delete using (auth.uid() = user_id);
