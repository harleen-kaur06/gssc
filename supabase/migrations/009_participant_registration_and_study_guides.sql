-- GGSSC participant registration and private study-guide storage.
create sequence if not exists public.participant_roll_sequence start 1;

create table if not exists public.event_participants (
  id uuid primary key default gen_random_uuid(),
  roll_number text not null unique,
  event_id uuid references public.content_items(id) on delete set null,
  participant_name text not null check (char_length(trim(participant_name)) between 2 and 120),
  guardian_name text not null default '' check (char_length(guardian_name) <= 120),
  email text not null check (char_length(email) <= 254),
  phone text not null check (char_length(phone) between 7 and 30),
  city text not null default '' check (char_length(city) <= 100),
  whatsapp_opt_in boolean not null default false,
  event_updates_opt_in boolean not null default false,
  registered_by_guardian boolean not null default false,
  status text not null default 'registered' check (status in ('registered','confirmed','cancelled','attended')),
  created_at timestamptz not null default now()
);

create index if not exists event_participants_event_idx on public.event_participants(event_id, created_at desc);
create index if not exists event_participants_created_idx on public.event_participants(created_at desc);

alter table public.event_participants enable row level security;
drop policy if exists "staff read event participants" on public.event_participants;
create policy "staff read event participants" on public.event_participants
for select to authenticated using (public.is_staff());
drop policy if exists "staff update event participants" on public.event_participants;
create policy "staff update event participants" on public.event_participants
for update to authenticated using (public.is_staff()) with check (public.is_staff());
grant select, update on public.event_participants to authenticated;
revoke all on public.event_participants from anon;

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
  if trim(coalesce(p_email,'')) !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}$' then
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
grant execute on function public.register_event_participant(uuid,text,text,text,text,text,boolean,boolean,boolean) to anon, authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('study-guides','study-guides',true,20971520,array['application/pdf','image/jpeg','image/png'])
on conflict (id) do update set public=true,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "public read study guides" on storage.objects;
create policy "public read study guides" on storage.objects
for select to anon, authenticated using (bucket_id='study-guides');
drop policy if exists "staff upload study guides" on storage.objects;
create policy "staff upload study guides" on storage.objects
for insert to authenticated with check (bucket_id='study-guides' and public.is_staff());
drop policy if exists "staff update study guides" on storage.objects;
create policy "staff update study guides" on storage.objects
for update to authenticated using (bucket_id='study-guides' and public.is_staff())
with check (bucket_id='study-guides' and public.is_staff());
drop policy if exists "staff delete study guides" on storage.objects;
create policy "staff delete study guides" on storage.objects
for delete to authenticated using (bucket_id='study-guides' and public.is_staff());
