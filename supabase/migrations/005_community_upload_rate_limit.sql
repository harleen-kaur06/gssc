-- Rate limit public community submissions without retaining raw IP addresses.
create table if not exists public.community_submission_rate_limits (
  ip_hash text primary key,
  window_started_at timestamptz not null,
  request_count integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.community_submission_rate_limits enable row level security;
revoke all on public.community_submission_rate_limits from anon, authenticated;
grant all on public.community_submission_rate_limits to service_role;

create or replace function public.ggssc_allow_community_submission(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_row public.community_submission_rate_limits%rowtype;
begin
  if p_ip_hash is null or length(p_ip_hash) <> 64 then
    return false;
  end if;
  insert into public.community_submission_rate_limits(ip_hash, window_started_at, request_count)
  values (p_ip_hash, now(), 1)
  on conflict (ip_hash) do nothing;

  select * into current_row
  from public.community_submission_rate_limits
  where ip_hash = p_ip_hash
  for update;

  if current_row.window_started_at < now() - interval '1 hour' then
    update public.community_submission_rate_limits
    set window_started_at = now(), request_count = 1, updated_at = now()
    where ip_hash = p_ip_hash;
    return true;
  end if;

  if current_row.request_count >= 3 then
    return false;
  end if;

  update public.community_submission_rate_limits
  set request_count = request_count + 1, updated_at = now()
  where ip_hash = p_ip_hash;
  return true;
end;
$$;
revoke all on function public.ggssc_allow_community_submission(text) from public, anon, authenticated;
grant execute on function public.ggssc_allow_community_submission(text) to service_role;

-- Feedback is not child media and does not need media-publication consent to be reviewed.
drop policy if exists "staff update community submissions" on public.community_submissions;
create policy "staff update community submissions"
  on public.community_submissions for update to authenticated
  using (public.is_staff())
  with check (
    public.is_staff()
    and (
      status <> 'approved'
      or submission_type = 'feedback'
      or (guardian_consent = true and publication_consent = true)
    )
  );
