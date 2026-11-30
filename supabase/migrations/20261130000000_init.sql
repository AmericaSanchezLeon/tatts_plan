-- Tattoo Plans: tatuajes, metas y fotos. Cada fila pertenece a quien la crea (RLS).

create table if not exists public.tattoos (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  artist text not null,
  instagram text,
  country text,
  city text,
  part text,
  idea text,
  budget numeric,
  currency text not null default 'MXN',
  when_text text,
  date date,
  status text not null default 'idea'
    check (status in ('idea', 'contactar', 'cotizado', 'agendado', 'espera', 'hecho')),
  ref text,
  notes text,
  photos jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  text text not null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.tattoos enable row level security;
alter table public.goals enable row level security;

create policy "tattoos: owner all" on public.tattoos
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

create policy "goals: owner all" on public.goals
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

create index if not exists tattoos_owner_idx on public.tattoos (owner);
create index if not exists goals_owner_idx on public.goals (owner);

-- Fotos: bucket público de lectura (rutas con UUID); solo la dueña sube/borra en su carpeta <user_id>/...
insert into storage.buckets (id, name, public)
values ('tattoo-photos', 'tattoo-photos', true)
on conflict (id) do nothing;

create policy "tattoo-photos: owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'tattoo-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "tattoo-photos: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'tattoo-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
