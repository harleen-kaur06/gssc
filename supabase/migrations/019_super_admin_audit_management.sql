-- Grant only Super Admins the ability to correct or remove audit entries.
-- Admins retain read-only access; editors/read-only users have no audit access.
create policy "super admins update staff activity logs"
  on public.staff_activity_logs
  for update to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

create policy "super admins delete staff activity logs"
  on public.staff_activity_logs
  for delete to authenticated
  using (public.is_super_admin());

grant update, delete on public.staff_activity_logs to authenticated;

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

-- Keep TRUNCATE prohibited for everyone, including Super Admins.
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
