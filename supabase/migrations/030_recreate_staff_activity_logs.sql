-- Recreate staff activity audit table if it was accidentally dropped.
-- Existing audit rows cannot be restored by this migration; this restores the schema and access controls.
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
drop policy if exists "admins and super admins read staff activity logs" on public.staff_activity_logs;
create policy "admins and super admins read staff activity logs"
  on public.staff_activity_logs
  for select to authenticated
  using (public.is_admin() or public.is_super_admin());

drop policy if exists "super admins update staff activity logs" on public.staff_activity_logs;
create policy "super admins update staff activity logs"
  on public.staff_activity_logs
  for update to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists "super admins delete staff activity logs" on public.staff_activity_logs;
create policy "super admins delete staff activity logs"
  on public.staff_activity_logs
  for delete to authenticated
  using (public.is_super_admin());

revoke all on public.staff_activity_logs from anon, authenticated, service_role;
grant select, update, delete on public.staff_activity_logs to authenticated;
grant select, insert on public.staff_activity_logs to service_role;

create or replace function public.prevent_staff_activity_log_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only a Super Admin may modify or delete security audit records.'
      using errcode = '42501';
  end if;
  if TG_OP = 'DELETE' then
    return OLD;
  end if;
  return NEW;
end;
$$;

create or replace function public.prevent_staff_activity_log_truncate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'TRUNCATE is prohibited for security audit records.'
    using errcode = '42501';
end;
$$;

drop trigger if exists staff_activity_logs_no_update_delete on public.staff_activity_logs;
create trigger staff_activity_logs_no_update_delete
  before update or delete on public.staff_activity_logs
  for each row execute function public.prevent_staff_activity_log_mutation();

drop trigger if exists staff_activity_logs_no_truncate on public.staff_activity_logs;
create trigger staff_activity_logs_no_truncate
  before truncate on public.staff_activity_logs
  for each statement execute function public.prevent_staff_activity_log_truncate();
