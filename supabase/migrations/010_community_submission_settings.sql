-- Portal-managed availability for public community submissions.
create table if not exists public.community_submission_settings (
  id integer primary key check (id = 1),
  dastaar_enabled boolean not null default false,
  shabad_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.community_submission_settings (id, dastaar_enabled, shabad_enabled)
values (1, false, false)
on conflict (id) do nothing;

alter table public.community_submission_settings enable row level security;

drop policy if exists "public read community submission settings" on public.community_submission_settings;
create policy "public read community submission settings"
  on public.community_submission_settings for select to anon, authenticated
  using (true);

drop policy if exists "staff update community submission settings" on public.community_submission_settings;
create policy "staff update community submission settings"
  on public.community_submission_settings for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

grant select on public.community_submission_settings to anon, authenticated;
grant update on public.community_submission_settings to authenticated;
revoke insert, delete on public.community_submission_settings from anon, authenticated;
