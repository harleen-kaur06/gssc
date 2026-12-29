-- Store one row per anonymous browser identifier. Refreshes update the row, not the unique count.
create table if not exists public.site_visitors (
 visitor_id uuid primary key,
 first_seen timestamptz not null default now(),
 last_seen timestamptz not null default now(),
 visit_count bigint not null default 1 check (visit_count > 0),
 ip_address text,
 country text not null default 'Unknown',
 city text not null default 'Unknown',
 last_page text not null default '/'
);
create index if not exists site_visitors_last_seen_idx on public.site_visitors(last_seen desc);
alter table public.site_visitors enable row level security;
revoke all on public.site_visitors from anon, authenticated;
grant select on public.site_visitors to service_role;

create or replace function public.record_site_visit(p_visitor_id uuid,p_country text,p_city text,p_page_path text,p_ip_address text)
returns void language plpgsql security definer set search_path = '' as $$
declare
 c text := left(coalesce(nullif(p_country,''),'Unknown'),80);
 t text := left(coalesce(nullif(p_city,''),'Unknown'),100);
 p text := left(coalesce(nullif(p_page_path,''),'/'),181);
begin
 if p_visitor_id is null then raise exception 'Visitor identifier is required.'; end if;
 insert into public.site_visitors(visitor_id,first_seen,last_seen,visit_count,ip_address,country,city,last_page)
 values(p_visitor_id,now(),now(),1,nullif(left(coalesce(p_ip_address,''),64),''),c,t,p)
 on conflict(visitor_id) do update set last_seen=now(),visit_count=public.site_visitors.visit_count+1,
 ip_address=coalesce(nullif(excluded.ip_address,''),public.site_visitors.ip_address),
 country=case when excluded.country<>'Unknown' then excluded.country else public.site_visitors.country end,
 city=case when excluded.city<>'Unknown' then excluded.city else public.site_visitors.city end,last_page=excluded.last_page;
 insert into public.site_visit_daily(visit_date,country,city,page_path,visits) values(current_date,c,t,p,1)
 on conflict(visit_date,country,city,page_path) do update set visits=public.site_visit_daily.visits+1;
end; $$;
revoke all on function public.record_site_visit(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.record_site_visit(uuid,text,text,text,text) to service_role;
