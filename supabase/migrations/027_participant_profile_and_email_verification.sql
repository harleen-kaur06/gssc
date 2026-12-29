-- Participant profile extensions, private reference-photo storage and one-time email verification.
alter table public.event_participants
  add column if not exists date_of_birth date,
  add column if not exists gender text not null default 'prefer_not_to_say',
  add column if not exists referral_source text not null default '',
  add column if not exists referral_details text not null default '',
  add column if not exists reference_photo_path text not null default '',
  add column if not exists previous_participant boolean not null default false;

alter table public.event_participants
  drop constraint if exists event_participants_gender_check;
alter table public.event_participants
  add constraint event_participants_gender_check
  check (gender in ('prefer_not_to_say','female','male','non_binary','self_describe'));

create table if not exists public.participant_email_verifications (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0 check (attempts between 0 and 5),
  verified_at timestamptz,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists participant_email_verifications_email_idx
  on public.participant_email_verifications(email,created_at desc);
alter table public.participant_email_verifications enable row level security;
revoke all on public.participant_email_verifications from anon, authenticated;
grant select,insert,update,delete on public.participant_email_verifications to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('participant-photos','participant-photos',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "staff read participant reference photos" on storage.objects;
create policy "staff read participant reference photos" on storage.objects
for select to authenticated using (bucket_id='participant-photos' and public.is_staff());
drop policy if exists "service role manage participant reference photos" on storage.objects;
create policy "service role manage participant reference photos" on storage.objects
for all to service_role using (bucket_id='participant-photos') with check (bucket_id='participant-photos');

create or replace function public.register_event_participant_v2(
  p_event_id uuid,
  p_participant_name text,
  p_guardian_name text,
  p_email text,
  p_phone text,
  p_city text,
  p_whatsapp_opt_in boolean,
  p_event_updates_opt_in boolean,
  p_registered_by_guardian boolean,
  p_date_of_birth date,
  p_gender text,
  p_referral_source text,
  p_referral_details text,
  p_previous_participant boolean,
  p_reference_photo_path text
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare v_roll text;
begin
  if char_length(trim(coalesce(p_participant_name,''))) < 2 or char_length(trim(coalesce(p_participant_name,''))) > 120 then
    raise exception 'Please enter the participant name.';
  end if;
  if trim(coalesce(p_email,'')) !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then
    raise exception 'Please enter a valid email address.';
  end if;
  if char_length(trim(coalesce(p_phone,''))) < 7 then raise exception 'Please enter a valid phone number.'; end if;
  if p_date_of_birth is null or p_date_of_birth > current_date or p_date_of_birth < date '1900-01-01' then raise exception 'Please enter a valid date of birth.'; end if;
  if coalesce(p_gender,'prefer_not_to_say') not in ('prefer_not_to_say','female','male','non_binary','self_describe') then raise exception 'Please choose a valid gender option.'; end if;
  if trim(coalesce(p_referral_source,'')) not in ('social_media','family','friend','relative','school','gurdwara','other') then raise exception 'Please select how you heard about GGSSC.'; end if;
  if p_event_id is not null and not exists (select 1 from public.content_items where id=p_event_id and kind='event' and published=true) then raise exception 'The selected event is not available for registration.'; end if;
  if p_registered_by_guardian and char_length(trim(coalesce(p_guardian_name,''))) < 2 then raise exception 'Please enter the parent or guardian name.'; end if;
  v_roll := 'GGSSC-' || to_char(now() at time zone 'UTC','YY') || '-' || lpad(nextval('public.participant_roll_sequence')::text,5,'0');
  insert into public.event_participants(roll_number,event_id,participant_name,guardian_name,email,phone,city,whatsapp_opt_in,event_updates_opt_in,registered_by_guardian,date_of_birth,gender,referral_source,referral_details,previous_participant,reference_photo_path)
  values(v_roll,p_event_id,trim(p_participant_name),trim(coalesce(p_guardian_name,'')),lower(trim(p_email)),trim(p_phone),trim(coalesce(p_city,'')),coalesce(p_whatsapp_opt_in,false),coalesce(p_event_updates_opt_in,false),coalesce(p_registered_by_guardian,false),p_date_of_birth,coalesce(p_gender,'prefer_not_to_say'),trim(p_referral_source),left(trim(coalesce(p_referral_details,'')),160),coalesce(p_previous_participant,false),coalesce(p_reference_photo_path,''));
  return v_roll;
end;
$$;
revoke all on function public.register_event_participant_v2(uuid,text,text,text,text,text,boolean,boolean,boolean,date,text,text,text,boolean,text) from public;
grant execute on function public.register_event_participant_v2(uuid,text,text,text,text,text,boolean,boolean,boolean,date,text,text,text,boolean,text) to service_role;
