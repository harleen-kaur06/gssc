-- Allow the Supabase Edge Function service role to create community submission metadata.
-- RLS remains enabled; the service_role is the trusted server-side role.
grant insert on table public.community_submissions to service_role;
