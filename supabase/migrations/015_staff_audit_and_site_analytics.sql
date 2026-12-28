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

create table if not exists public.site_visit_daily (
  visit_date date not null default current_date,
  country text not null default 'Unknown',
  city text not null default 'Unknown',
  page_path text not null default '/',
  visits bigint not null default 0 check (visits >= 0),
  primary key (visit_date, country, city, page_path)
);
alter table public.site_visit_daily enable row level security;
revoke all on public.site_visit_daily from anon, authenticated;

create or replace function public.increment_site_visit(p_country text, p_city text, p_page_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.site_visit_daily(visit_date, country, city, page_path, visits)
  values (current_date, left(coalesce(nullif(p_country,''),'Unknown'),80), left(coalesce(nullif(p_city,''),'Unknown'),100), left(coalesce(nullif(p_page_path,''),'/'),181), 1)
  on conflict (visit_date, country, city, page_path)
  do update set visits = public.site_visit_daily.visits + 1;
end;
$$;
revoke all on function public.increment_site_visit(text,text,text) from public, anon, authenticated;
grant execute on function public.increment_site_visit(text,text,text) to service_role;
