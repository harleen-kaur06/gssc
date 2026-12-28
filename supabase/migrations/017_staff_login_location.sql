alter table public.staff_activity_logs
  add column if not exists location_country text not null default 'Unknown',
  add column if not exists location_city text not null default 'Unknown';
