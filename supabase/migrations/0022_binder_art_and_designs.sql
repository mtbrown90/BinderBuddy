-- ============================================================
-- Michi layouts: uploaded artwork, shared page designs and reports.
--
-- All writes go through server actions and routes using the service role
-- (that's where uploads and titles get scanned), so these tables have
-- read policies only.
--
-- Run this once in the Supabase SQL editor.
-- ============================================================

-- Private: files are only ever served through /api/binder-art/[id].
insert into storage.buckets (id, name, public) values ('binder-art', 'binder-art', false)
on conflict (id) do nothing;

create table binder_art (
    id         uuid primary key,
    user_id    uuid not null references auth.users(id) on delete cascade,
    title      text not null default '',
    path       text not null,
    -- ok = usable; review = waiting for an admin; rejected = never shown
    status     text not null default 'review' check (status in ('ok', 'review', 'rejected')),
    reason     text,
    -- true once it's part of a shared design, so others may load it
    shared     boolean not null default false,
    created_at timestamptz not null default now()
);

create table binder_designs (
    id          uuid primary key default gen_random_uuid(),
    user_id     uuid not null references auth.users(id) on delete cascade,
    title       text not null check (char_length(title) between 1 and 60),
    description text not null default '',
    pockets     integer not null check (pockets in (4, 9, 12, 16)),
    -- one page, same shape as binders.slots
    slots       jsonb not null,
    search_text text not null default '',
    status      text not null default 'review' check (status in ('public', 'review', 'rejected')),
    reason      text,
    created_at  timestamptz not null default now()
);

create table binder_reports (
    design_id  uuid not null references binder_designs(id) on delete cascade,
    user_id    uuid not null references auth.users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (design_id, user_id)
);

create index idx_binder_art_user on binder_art(user_id);
create index idx_binder_designs_status on binder_designs(status, created_at desc);

alter table binder_art enable row level security;
alter table binder_designs enable row level security;
alter table binder_reports enable row level security;

create policy "read own art" on binder_art for select using (auth.uid() = user_id);
create policy "read public or own designs" on binder_designs
  for select to authenticated using (status = 'public' or auth.uid() = user_id);
