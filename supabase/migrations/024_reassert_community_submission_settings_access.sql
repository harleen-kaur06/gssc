-- Reassert schema and table privileges for public community submission settings.
-- The public form reads this singleton to decide which submission types are available.
grant usage on schema public to anon, authenticated;
grant select on table public.community_submission_settings to anon, authenticated;
grant update on table public.community_submission_settings to authenticated;

alter table public.community_submission_settings enable row level security;

drop policy if exists "public read community submission settings" on public.community_submission_settings;
create policy "public read community submission settings"
  on public.community_submission_settings
  for select
  to anon, authenticated
  using (true);

drop policy if exists "staff update community submission settings" on public.community_submission_settings;
create policy "staff update community submission settings"
  on public.community_submission_settings
  for update
  to authenticated
  using (public.is_staff())
  with check (public.is_staff());

insert into public.community_submission_settings (id, dastaar_enabled, shabad_enabled)
values (1, false, false)
on conflict (id) do nothing;

revoke insert, delete on table public.community_submission_settings from anon, authenticated;
