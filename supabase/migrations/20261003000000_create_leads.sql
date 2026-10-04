create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  email text not null check (char_length(trim(email)) <= 254),
  phone text not null check (char_length(trim(phone)) between 7 and 40),
  created_at timestamptz not null default now()
);
alter table public.leads enable row level security;
create policy "Anyone can submit a lead" on public.leads for insert to anon, authenticated with check (true);
