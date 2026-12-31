-- Tailorix AI persistence setup
-- Run in the Supabase SQL Editor for the project configured in Cloudflare Pages.

create table if not exists public.deconstructions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  garment_type text not null,
  measurements jsonb not null default '{}'::jsonb,
  tailoring_rules text not null default '',
  original_image_url text,
  pieces jsonb not null default '[]'::jsonb,
  reconstruction_svg text not null default '',
  cutting_table_svg text not null default '',
  construction_guide jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists deconstructions_user_created_idx
  on public.deconstructions (user_id, created_at desc);

alter table public.deconstructions enable row level security;
grant select, insert, delete on public.deconstructions to authenticated;

drop policy if exists "Tailors can read their own deconstructions" on public.deconstructions;
create policy "Tailors can read their own deconstructions"
  on public.deconstructions for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Tailors can create their own deconstructions" on public.deconstructions;
create policy "Tailors can create their own deconstructions"
  on public.deconstructions for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Tailors can delete their own deconstructions" on public.deconstructions;
create policy "Tailors can delete their own deconstructions"
  on public.deconstructions for delete to authenticated
  using (auth.uid() = user_id);

-- Public URLs allow the API and result board to load garment references.
insert into storage.buckets (id, name, public)
values ('garment-uploads', 'garment-uploads', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "Tailors can upload into their own garment folder" on storage.objects;
create policy "Tailors can upload into their own garment folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'garment-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Tailors can delete files from their own garment folder" on storage.objects;
create policy "Tailors can delete files from their own garment folder"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'garment-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
