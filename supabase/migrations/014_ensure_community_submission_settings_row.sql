-- Ensure the staff portal always has its single settings row.
insert into public.community_submission_settings (id, dastaar_enabled, shabad_enabled)
values (1, false, false)
on conflict (id) do nothing;
