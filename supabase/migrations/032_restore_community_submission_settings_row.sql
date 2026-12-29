-- Restore the singleton settings record used by the staff portal.
-- The portal intentionally updates this row rather than allowing browser-side inserts.
insert into public.community_submission_settings (id, dastaar_enabled, shabad_enabled)
values (1, false, false)
on conflict (id) do nothing;

-- Reassert the expected browser permissions without granting insert/delete.
grant usage on schema public to anon, authenticated;
grant select on table public.community_submission_settings to anon, authenticated;
grant update on table public.community_submission_settings to authenticated;
revoke insert, delete on table public.community_submission_settings from anon, authenticated;
