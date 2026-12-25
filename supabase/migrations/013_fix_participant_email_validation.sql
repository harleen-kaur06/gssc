-- Fix email validation in the participant registration RPC.
-- Use [.] for a literal dot so SQL string escaping cannot alter the regex.
create or replace function public.register_event_participant(
  p_event_id uuid,
  p_participant_name text,
  p_guardian_name text,
  p_email text,
  p_phone text,
  p_city text,
  p_whatsapp_opt_in boolean,
  p_event_updates_opt_in boolean,
  p_registered_by_guardian boolean
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_roll text;
begin
  if char_length(trim(coalesce(p_participant_name,''))) < 2
     or char_length(trim(coalesce(p_participant_name,''))) > 120 then
    raise exception 'Please enter the participant name.';
  end if;
  if trim(coalesce(p_email,'')) !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+[.][A-Z]{2,}$' then
    raise exception 'Please enter a valid email address.';
  end if;
  if char_length(trim(coalesce(p_phone,''))) < 7 then
    raise exception 'Please enter a valid phone number.';
  end if;
  if p_event_id is not null and not exists (
    select 1 from public.content_items where id=p_event_id and kind='event' and published=true
  ) then
    raise exception 'The selected event is not available for registration.';
  end if;
  if p_registered_by_guardian and char_length(trim(coalesce(p_guardian_name,''))) < 2 then
    raise exception 'Please enter the parent or guardian name.';
  end if;

  v_roll := 'GGSSC-' || to_char(now() at time zone 'UTC','YY') || '-' ||
            lpad(nextval('public.participant_roll_sequence')::text,5,'0');

  insert into public.event_participants(
    roll_number,event_id,participant_name,guardian_name,email,phone,city,
    whatsapp_opt_in,event_updates_opt_in,registered_by_guardian
  ) values (
    v_roll,p_event_id,trim(p_participant_name),trim(coalesce(p_guardian_name,'')),
    lower(trim(p_email)),trim(p_phone),trim(coalesce(p_city,'')),
    coalesce(p_whatsapp_opt_in,false),coalesce(p_event_updates_opt_in,false),
    coalesce(p_registered_by_guardian,false)
  );
  return v_roll;
end;
$$;

revoke all on function public.register_event_participant(uuid,text,text,text,text,text,boolean,boolean,boolean) from public;
grant execute on function public.register_event_participant(uuid,text,text,text,text,text,boolean,boolean,boolean) to anon, authenticated, service_role;
