-- Allow the trusted community gallery Edge Function to read submission metadata.
-- Public users still cannot query this table directly; the function filters
-- approved records with explicit publication consent before returning them.
grant select on table public.community_submissions to service_role;
