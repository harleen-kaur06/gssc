-- Allow the trusted registration Edge Function to read existing participant profiles
-- after the user has verified ownership of their email address.
grant select on table public.event_participants to service_role;
