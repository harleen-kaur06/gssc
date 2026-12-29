-- Ensure the trusted community-upload Edge Function can read settings
-- and create submission metadata, independently of browser role grants.
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.community_submission_settings to service_role;
grant select, insert, update, delete on table public.community_submissions to service_role;

-- The rate-limit RPC is called only by the trusted Edge Function.
grant execute on function public.ggssc_allow_community_submission(text) to service_role;
