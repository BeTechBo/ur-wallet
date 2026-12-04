-- Safe Non-Destructive Migration: Add Multi-Group Support for Secret Santa
-- Preserves all existing 30 participants, pairings, revealed_at, and email_sent_at timestamps!
-- Run this in Supabase SQL Editor.

-- 1. Create Groups Table
create table if not exists public.secret_santa_groups (
  id uuid default uuid_generate_v4() primary key,
  name text not null unique,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.secret_santa_groups enable row level security;

drop policy if exists "Authenticated users can view secret santa groups" on public.secret_santa_groups;
create policy "Authenticated users can view secret santa groups" on public.secret_santa_groups
  for select using (auth.role() = 'authenticated');

drop policy if exists "Admins can manage secret santa groups" on public.secret_santa_groups;
create policy "Admins can manage secret santa groups" on public.secret_santa_groups
  for all using (
    auth.uid() in (select id from public.profiles where role = 'admin')
  );

-- 2. Create the initial Main Group for the existing 30 participants
insert into public.secret_santa_groups (name)
values ('Main Group')
on conflict (name) do nothing;

-- 3. Add group_id column to participants & assignments (non-destructive)
alter table public.secret_santa_participants
  add column if not exists group_id uuid references public.secret_santa_groups(id) on delete cascade;

alter table public.secret_santa_assignments
  add column if not exists group_id uuid references public.secret_santa_groups(id) on delete cascade;

-- 4. Backfill existing rows into Main Group
update public.secret_santa_participants
set group_id = (select id from public.secret_santa_groups where name = 'Main Group')
where group_id is null;

update public.secret_santa_assignments
set group_id = (select id from public.secret_santa_groups where name = 'Main Group')
where group_id is null;

-- 5. Enforce NOT NULL now that all existing rows are backfilled
alter table public.secret_santa_participants
  alter column group_id set not null;

alter table public.secret_santa_assignments
  alter column group_id set not null;

-- 6. Replace global unique constraints with per-group unique constraints
alter table public.secret_santa_participants
  drop constraint if exists secret_santa_participants_user_id_key;
alter table public.secret_santa_participants
  drop constraint if exists secret_santa_participants_guest_name_key;

alter table public.secret_santa_participants
  drop constraint if exists secret_santa_participants_group_user_key;
alter table public.secret_santa_participants
  add constraint secret_santa_participants_group_user_key unique (group_id, user_id);

alter table public.secret_santa_participants
  drop constraint if exists secret_santa_participants_group_guest_key;
alter table public.secret_santa_participants
  add constraint secret_santa_participants_group_guest_key unique (group_id, guest_name);

alter table public.secret_santa_assignments
  drop constraint if exists secret_santa_assignments_giver_user_id_key;

alter table public.secret_santa_assignments
  drop constraint if exists secret_santa_assignments_group_giver_user_key;
alter table public.secret_santa_assignments
  add constraint secret_santa_assignments_group_giver_user_key unique (group_id, giver_user_id);
