-- GGSSC Canada initial database schema
create extension if not exists pgcrypto;

create table if not exists public.staff_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','editor')),
  created_at timestamptz not null default now()
);

create table if not exists public.content_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('course','resource','event','announcement')),
  title text not null check (char_length(title) between 1 and 160),
  slug text not null unique check (char_length(slug) between 1 and 180),
  summary text not null default '' check (char_length(summary) <= 400),
  body text not null default '',
  published boolean not null default false,
  starts_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists content_items_public_idx
  on public.content_items (published, kind, created_at desc);

-- SECURITY DEFINER helpers avoid recursive RLS checks on staff_roles.
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.staff_roles r where r.user_id = (select auth.uid())) $$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.staff_roles r where r.user_id = (select auth.uid()) and r.role = 'admin') $$;

revoke all on function public.is_staff() from public;
revoke all on function public.is_admin() from public;
grant execute on function public.is_staff() to anon, authenticated;
grant execute on function public.is_admin() to authenticated;

alter table public.staff_roles enable row level security;
alter table public.content_items enable row level security;

drop policy if exists "read own role or admin" on public.staff_roles;
create policy "read own role or admin" on public.staff_roles
for select to authenticated
using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "admins manage roles" on public.staff_roles;
create policy "admins manage roles" on public.staff_roles
for all to authenticated
using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public reads published or staff reads all" on public.content_items;
create policy "public reads published or staff reads all" on public.content_items
for select to anon, authenticated
using (published = true or public.is_staff());

drop policy if exists "staff create content" on public.content_items;
create policy "staff create content" on public.content_items
for insert to authenticated
with check (public.is_staff() and created_by = (select auth.uid()));

drop policy if exists "staff update content" on public.content_items;
create policy "staff update content" on public.content_items
for update to authenticated
using (public.is_staff()) with check (public.is_staff());

drop policy if exists "admins delete content" on public.content_items;
create policy "admins delete content" on public.content_items
for delete to authenticated using (public.is_admin());

grant select on public.content_items to anon, authenticated;
grant insert, update, delete on public.content_items to authenticated;
grant select, insert, update, delete on public.staff_roles to authenticated;
