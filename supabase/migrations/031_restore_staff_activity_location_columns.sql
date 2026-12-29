-- Restore the location fields expected by portal-analytics after staff_activity_logs was recreated.
alter table public.staff_activity_logs
  add column if not exists location_country text not null default 'Unknown',
  add column if not exists location_city text not null default 'Unknown';

-- The Edge Function writes audit rows with the service role.
grant select, insert on public.staff_activity_logs to service_role;
grant usage, select on sequence public.staff_activity_logs_id_seq to service_role;
