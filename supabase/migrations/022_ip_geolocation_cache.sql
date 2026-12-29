-- Cache IP geolocation results so repeat visits do not consume provider lookups.
create table if not exists public.ip_geolocation_cache (
 ip_address text primary key,
 country text not null default 'Unknown',
 city text not null default 'Unknown',
 region text,
 country_code text,
 looked_up_at timestamptz not null default now()
);
create index if not exists ip_geolocation_cache_looked_up_idx on public.ip_geolocation_cache(looked_up_at);
alter table public.ip_geolocation_cache enable row level security;
revoke all on public.ip_geolocation_cache from anon, authenticated;
grant select, insert, update on public.ip_geolocation_cache to service_role;
