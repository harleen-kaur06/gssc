-- Backend-managed registration form configuration.
create table if not exists public.registration_form_config (
  id integer primary key check (id=1),
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.registration_form_config enable row level security;
drop policy if exists "public read published registration form" on public.registration_form_config;
create policy "public read published registration form" on public.registration_form_config
for select to anon, authenticated using (coalesce((config->>'published')::boolean,true)=true);
drop policy if exists "staff manage registration form config" on public.registration_form_config;
create policy "staff manage registration form config" on public.registration_form_config
for all to authenticated using (public.is_staff()) with check (public.is_staff());
grant select on public.registration_form_config to anon, authenticated;
grant update on public.registration_form_config to authenticated;
insert into public.registration_form_config(id,config) values (1, jsonb_build_object(
 'published',true,
 'title','Participant registration',
 'intro','Register for upcoming GGSSC events and receive event information, updates and your participant reference number.',
 'submitLabel','Register as a participant',
 'successMessage','Your registration has been received.',
 'fields', jsonb_build_array(
  jsonb_build_object('key','event','label','Event','help','Choose an event or general GGSSC updates.','enabled',true,'required',false),
  jsonb_build_object('key','previous','label','Have you participated in a GGSSC programme or event before?','help','Returning participants can verify their email to load saved details.','enabled',true,'required',true),
  jsonb_build_object('key','name','label','Participant full name','help','Enter the participant’s full name.','enabled',true,'required',true),
  jsonb_build_object('key','dob','label','Date of birth','help','Age is calculated automatically.','enabled',true,'required',true),
  jsonb_build_object('key','gender','label','Gender','help','Optional.','enabled',true,'required',false),
  jsonb_build_object('key','guardian','label','Parent / guardian confirmation','help','Required for participants under 18.','enabled',true,'required',false),
  jsonb_build_object('key','guardianName','label','Parent / guardian full name','help','Enter the parent or guardian name when applicable.','enabled',true,'required',false),
  jsonb_build_object('key','email','label','Email address','help','Returning participants must verify the email address on file.','enabled',true,'required',true),
  jsonb_build_object('key','phone','label','Mobile / WhatsApp number','help','Include country code where possible.','enabled',true,'required',true),
  jsonb_build_object('key','city','label','City','help','','enabled',true,'required',false),
  jsonb_build_object('key','referral','label','How did you hear about GGSSC?','help','','enabled',true,'required',true),
  jsonb_build_object('key','photo','label','Participant reference photo','help','Optional; visible to authorized staff only.','enabled',true,'required',false),
  jsonb_build_object('key','updates','label','Email updates consent','help','','enabled',true,'required',false),
  jsonb_build_object('key','whatsapp','label','WhatsApp updates consent','help','','enabled',true,'required',false)
 )
)) on conflict (id) do nothing;
