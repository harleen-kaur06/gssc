-- Separate staff audit records from anonymous aggregate website visits.
create table if not exists public.staff_activity_logs (
  id bigint generated always as identity primary key,
  category text not null check (category in ('login','content','participants','submissions','settings')),
  action text not null,
  actor_id uuid references auth.users(id) on delete set null,
  actor_email text,
  entity_type text,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists staff_activity_logs_category_created_idx
  on public.staff_activity_logs(category, created_at desc);
alter table public.staff_activity_logs enable row level security;
drop policy if exists "admins read staff activity logs" on public.staff_activity_logs;
create policy "admins read staff activity logs" on public.staff_activity_logs
  for select to authenticated using (public.is_admin());
revoke all on public.staff_activity_logs from anon, authenticated;
grant select on public.staff_activity_logs to authenticated;

create table if not exists public.site_visit_events (
  id bigint generated always as identity primary key,
  country text not null default 'Unknown',
  city text not null default 'Unknown',
  page_path text not null default '/',
  created_at timestamptz not null default now()
);
create index if not exists site_visit_events_created_idx on public.site_visit_events(created_at desc);
create index if not exists site_visit_events_country_city_idx on public.site_visit_events(country, city);
alter table public.site_visit_events enable row level security;
revoke all on public.site_visit_events from anon, authenticated;

-- The Edge Function uses the service role to write/read these tables.
