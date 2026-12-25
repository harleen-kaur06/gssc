-- The registration Edge Function calls this RPC using the Supabase service-role key.
-- Explicitly grant execute to service_role so the server-side registration flow can call it.
grant execute on function public.register_event_participant(uuid,text,text,text,text,text,boolean,boolean,boolean) to service_role;
