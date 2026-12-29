-- Allow trusted Edge Functions using the server-side Supabase key to manage staff role records.
-- Do not grant these permissions to anon; browser staff access remains governed by RLS.
grant select, insert, update on table public.staff_roles to service_role;
