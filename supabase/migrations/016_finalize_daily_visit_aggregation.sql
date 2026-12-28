-- Idempotent follow-up for installations where migration 015 was applied
-- before daily visit aggregation was finalized.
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
