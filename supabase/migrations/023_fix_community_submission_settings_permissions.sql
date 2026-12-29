-- Restore the intended staff read/update privileges for community submission settings.
-- No INSERT or DELETE privileges are granted to browser-authenticated users.
grant select on table public.community_submission_settings to anon, authenticated;
grant update on table public.community_submission_settings to authenticated;

-- Ensure the singleton settings record exists for the portal's UPDATE operation.
insert into public.community_submission_settings (id, dastaar_enabled, shabad_enabled)
values (1, false, false)
on conflict (id) do nothing;
