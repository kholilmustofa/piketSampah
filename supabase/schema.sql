-- Jalankan SQL ini sekali di Supabase SQL Editor (Project -> SQL Editor -> New Query)

create table if not exists public.queue_state (
  id integer primary key,
  members jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.queue_logs (
  id uuid primary key default gen_random_uuid(),
  member_name text not null,
  actor_name text,
  action text not null check (action in ('done', 'skipped')),
  photo_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  member_id text,
  p256dh text not null,
  auth text not null,
  updated_at timestamptz not null default now()
);

-- Jika tabel queue_logs sudah ada sebelumnya, pastikan kolom baru tersedia
alter table public.queue_logs add column if not exists actor_name text;
alter table public.queue_logs add column if not exists photo_url text;

-- Seed 10 anggota awal
insert into public.queue_state (id, members)
values (
  1,
  '[
    {"id": "member-1", "name": "Anggota 1"},
    {"id": "member-2", "name": "Anggota 2"},
    {"id": "member-3", "name": "Anggota 3"},
    {"id": "member-4", "name": "Anggota 4"},
    {"id": "member-5", "name": "Anggota 5"},
    {"id": "member-6", "name": "Anggota 6"},
    {"id": "member-7", "name": "Anggota 7"},
    {"id": "member-8", "name": "Anggota 8"},
    {"id": "member-9", "name": "Anggota 9"},
    {"id": "member-10", "name": "Anggota 10"}
  ]'::jsonb
)
on conflict (id) do nothing;

-- Akses terbuka untuk grup kontrakan (tanpa login)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.queue_state to anon, authenticated;
grant select, insert, update, delete on table public.queue_logs to anon, authenticated;
grant select, insert, update, delete on table public.push_subscriptions to anon, authenticated;

alter table public.queue_state enable row level security;
alter table public.queue_logs enable row level security;
alter table public.push_subscriptions enable row level security;

drop policy if exists "Allow public read queue_state" on public.queue_state;
create policy "Allow public read queue_state"
  on public.queue_state for select using (true);

drop policy if exists "Allow public write queue_state" on public.queue_state;
create policy "Allow public write queue_state"
  on public.queue_state for all using (true) with check (true);

drop policy if exists "Allow public read queue_logs" on public.queue_logs;
create policy "Allow public read queue_logs"
  on public.queue_logs for select using (true);

drop policy if exists "Allow public write queue_logs" on public.queue_logs;
create policy "Allow public write queue_logs"
  on public.queue_logs for all using (true) with check (true);

drop policy if exists "Allow public access push_subscriptions" on public.push_subscriptions;
create policy "Allow public access push_subscriptions"
  on public.push_subscriptions for all using (true) with check (true);

-- Bucket Storage gratis untuk bukti foto buang sampah
insert into storage.buckets (id, name, public)
values ('proofs', 'proofs', true)
on conflict (id) do nothing;

drop policy if exists "Public read proofs" on storage.objects;
create policy "Public read proofs"
  on storage.objects for select
  using (bucket_id = 'proofs');

drop policy if exists "Public upload proofs" on storage.objects;
create policy "Public upload proofs"
  on storage.objects for insert
  with check (bucket_id = 'proofs');

-- Aktifkan Realtime agar perubahan langsung tampil di HP semua anggota
alter publication supabase_realtime add table public.queue_state;
alter publication supabase_realtime add table public.queue_logs;
