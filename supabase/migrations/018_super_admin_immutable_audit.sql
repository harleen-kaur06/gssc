-- GGSSC staff role tiers and tamper-resistant audit history.
-- Role values are application roles stored per authenticated user.
alter table public.staff_roles drop constraint if exists staff_roles_role_check;
alter table public.staff_roles
  add constraint staff_roles_role_check
  check (role in ('read_only','editor','admin','super_admin'));

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_roles r
    where r.user_id = (select auth.uid()) and r.role = 'super_admin'
  );
$$;
revoke all on function public.is_super_admin() from public;
grant execute on function public.is_super_admin() to authenticated;

drop policy if exists "admins read staff activity logs" on public.staff_activity_logs;
drop policy if exists "admins and super admins read staff activity logs" on public.staff_activity_logs;
create policy "admins and super admins read staff activity logs"
  on public.staff_activity_logs
  for select to authenticated
  using (public.is_admin() or public.is_super_admin());

-- Make the audit table append-only for application roles, including service_role.
revoke all on public.staff_activity_logs from anon, authenticated, service_role;
grant select on public.staff_activity_logs to authenticated;
grant select, insert on public.staff_activity_logs to service_role;

create or replace function public.prevent_staff_activity_log_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Security audit logs are immutable; UPDATE, DELETE and TRUNCATE are prohibited.'
    using errcode = '55000';
end;
$$;

drop trigger if exists staff_activity_logs_no_update_delete on public.staff_activity_logs;
create trigger staff_activity_logs_no_update_delete
  before update or delete on public.staff_activity_logs
  for each row execute function public.prevent_staff_activity_log_mutation();

drop trigger if exists staff_activity_logs_no_truncate on public.staff_activity_logs;
create trigger staff_activity_logs_no_truncate
  before truncate on public.staff_activity_logs
  for each statement execute function public.prevent_staff_activity_log_mutation();
