-- Secret Santa Game Tables (Supports registered members + offline guest players like Mariam Mofeed)
-- Run this in Supabase SQL Editor before using Secret Santa in Admin

drop table if exists public.secret_santa_assignments;
drop table if exists public.secret_santa_participants;

create table public.secret_santa_participants (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid unique references public.profiles(id) on delete cascade,
  guest_name text unique,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  check (
    (user_id is not null and guest_name is null) or
    (user_id is null and guest_name is not null)
  )
);

create table public.secret_santa_assignments (
  id uuid default uuid_generate_v4() primary key,
  giver_participant_id uuid not null unique references public.secret_santa_participants(id) on delete cascade,
  receiver_participant_id uuid not null unique references public.secret_santa_participants(id) on delete cascade,
  giver_user_id uuid unique references public.profiles(id) on delete cascade,
  revealed_at timestamp with time zone,
  email_sent_at timestamp with time zone,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  check (giver_participant_id <> receiver_participant_id)
);

-- Enable RLS
alter table public.secret_santa_participants enable row level security;
alter table public.secret_santa_assignments enable row level security;

-- Participants Policies
drop policy if exists "Users can view own secret santa participation" on public.secret_santa_participants;
create policy "Users can view own secret santa participation" on public.secret_santa_participants
  for select using (auth.uid() = user_id);

drop policy if exists "Admins can manage secret santa participants" on public.secret_santa_participants;
create policy "Admins can manage secret santa participants" on public.secret_santa_participants
  for all using (
    auth.uid() in (select id from public.profiles where role = 'admin')
  );

-- Assignments Policies (Givers only ever see their own row, never who drew them)
drop policy if exists "Users can view own secret santa assignment" on public.secret_santa_assignments;
create policy "Users can view own secret santa assignment" on public.secret_santa_assignments
  for select using (auth.uid() = giver_user_id);

drop policy if exists "Users can mark own secret santa revealed" on public.secret_santa_assignments;
create policy "Users can mark own secret santa revealed" on public.secret_santa_assignments
  for update using (auth.uid() = giver_user_id)
  with check (auth.uid() = giver_user_id);

drop policy if exists "Admins can manage secret santa assignments" on public.secret_santa_assignments;
create policy "Admins can manage secret santa assignments" on public.secret_santa_assignments
  for all using (
    auth.uid() in (select id from public.profiles where role = 'admin')
  );

-- Pre-seed the 29 registered participants
insert into public.secret_santa_participants (user_id)
select id from public.profiles
where id in (
  'ba9df9a2-28e5-4fb6-ad32-9acfcec6b165', -- Ebram Raafat
  '80c7673d-be4a-4b07-a9f1-2e9cfb022a79', -- Elaria Ashraf
  'b0a72b56-5d76-468d-9663-15084538b124', -- Manuel Mina Mahfouz
  'c4c135c8-0c2f-450b-a236-16fc0871f003', -- Tony Milad
  'cfe6ede9-7337-436d-b3fc-289a78255395', -- Shantel Mansy
  '8c56d3af-0e45-405c-8b57-0f23e1dcd814', -- Mora Magdy
  '877a85f0-9eb4-4658-8f96-96e7c32ae2a6', -- Youssef Nader
  '2c95a42c-c6b4-47f7-ab9a-c14262b4a453', -- Marvina Gress
  'd4a7be63-5344-47ea-8186-ece1069aee58', -- Kero Remon
  '82f51374-856d-42bc-88e9-7e58f4257357', -- Karen Abdelshahid
  '05d2c511-3d77-4d01-83ed-6597cddaa2e2', -- Ledia Emad
  '0ce03d2d-773e-4210-ab41-0bd525d8abf9', -- Magdoleen Matthias
  '1cd9a142-af9a-4783-a28c-0ec17a73805d', -- Christie Azer
  '31da27af-8d2e-4b80-9721-c428ec10549a', -- Mariam Atta
  '11f79a7e-3fd8-47ca-b01e-e6a397825482', -- Sophia Essam Halim
  '3def0d76-ede2-4c7c-a3ee-ca385733dd3c', -- Mariam Usama
  'a9f813be-4f5b-4d93-b5d4-2c931da6ac7c', -- Jessica Gerges
  '3950bd67-9879-468d-9f1b-48032cc73594', -- Ebram Youssef
  'beab3147-35b4-496c-b74e-d666047c891b', -- Yohanna Emad
  'db679ac2-6c5c-4412-bf73-32ab9275a530', -- Mark Wasim Attia
  '6cce54ce-5e1f-48ae-827d-19ffbed1ea70', -- Jerome Maged
  '85c442f6-cb51-4b50-a2e2-6246f7a32c5c', -- Rachel Takla
  '2eae7031-2407-43b4-8534-567f821f2fdd', -- Mariam Ayman
  '06daefef-e160-4213-877d-009d6032130f', -- Bavly Peter
  '8f3339d5-d74d-48fd-9d34-230781d4d34f', -- Carl Nader
  'b8c40d92-945d-4770-bd7b-819cdf65403b', -- Kareem Baher
  '4b93eaf4-175d-4d1a-b01a-2d42da20421a', -- Marcelino Samer
  'bde738ff-2118-42c7-97ba-375d868ea32d', -- Martin Wael
  'af67e5c3-1683-4104-9fea-dfcb2da638e0'  -- Pavli Remon
)
on conflict (user_id) do nothing;

-- Pre-seed offline participant (not on the website, no email sent)
insert into public.secret_santa_participants (guest_name)
values ('Mariam Mofeed')
on conflict (guest_name) do nothing;
