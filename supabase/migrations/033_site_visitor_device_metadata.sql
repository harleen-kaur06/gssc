-- Add coarse browser and device labels to anonymous visitor records.
alter table public.site_visitors
  add column if not exists browser text not null default 'Unknown',
  add column if not exists device text not null default 'Unknown';

grant select on table public.site_visitors to service_role;
grant update (browser, device) on table public.site_visitors to service_role;
