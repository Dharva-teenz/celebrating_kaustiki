create table if not exists public.farewell_notes (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users(id) on delete restrict,
  author_name text not null,
  title text not null,
  message text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.farewell_notes add column if not exists author_id uuid references auth.users(id) on delete restrict;
alter table public.farewell_notes add column if not exists author_name text;
alter table public.farewell_notes add column if not exists title text;
alter table public.farewell_notes add column if not exists message text;
alter table public.farewell_notes add column if not exists created_at timestamptz not null default now();
alter table public.farewell_notes add column if not exists updated_at timestamptz not null default now();

alter table public.farewell_notes alter column author_id drop not null;
alter table public.farewell_notes alter column author_id drop default;
alter table public.farewell_notes drop constraint if exists farewell_notes_author_name_check;
alter table public.farewell_notes drop constraint if exists farewell_notes_title_check;
alter table public.farewell_notes drop constraint if exists farewell_notes_author_name_length_check;
alter table public.farewell_notes drop constraint if exists farewell_notes_title_length_check;

alter table public.farewell_notes enable row level security;
grant usage on schema public to anon, authenticated;
revoke all on table public.farewell_notes from public, anon, authenticated;
grant select on public.farewell_notes to anon, authenticated;
grant insert (author_name, title, message) on public.farewell_notes to anon, authenticated;
grant update (author_name, title, message, updated_at) on public.farewell_notes to anon, authenticated;

drop policy if exists "Anyone can read farewell notes" on public.farewell_notes;
drop policy if exists "Public can read farewell notes" on public.farewell_notes;
create policy "Public can read farewell notes"
  on public.farewell_notes for select to anon, authenticated
  using (true);

drop policy if exists "Signed-in authors can create notes" on public.farewell_notes;
drop policy if exists "Visitors can create notes" on public.farewell_notes;
create policy "Visitors can create notes"
  on public.farewell_notes for insert to anon, authenticated
  with check (true);

drop policy if exists "Authors can update their own notes" on public.farewell_notes;
drop policy if exists "Visitors can edit farewell notes" on public.farewell_notes;
create policy "Visitors can edit farewell notes"
  on public.farewell_notes for update to anon, authenticated
  using (true)
  with check (true);

create or replace function public.set_farewell_note_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists farewell_notes_updated_at on public.farewell_notes;
create trigger farewell_notes_updated_at
  before update on public.farewell_notes
  for each row execute function public.set_farewell_note_updated_at();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'farewell_notes'
     ) then
    execute 'alter publication supabase_realtime add table public.farewell_notes';
  end if;
end;
$$;
