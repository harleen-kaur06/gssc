-- GGSSC community submissions: file bytes are stored in private Google Drive,
-- while this table stores only submission metadata and moderation state.
create table if not exists public.community_submissions (
  id uuid primary key default gen_random_uuid(),
  submission_type text not null check (submission_type in ('feedback','dastaar_photo','shabad_recitation')),
  display_name text not null default '' check (char_length(display_name) <= 80),
  event_slug text,
  message text not null default '' check (char_length(message) <= 2000),
  shabad_title text not null default '' check (char_length(shabad_title) <= 180),
  drive_file_id text,
  drive_file_name text not null default '' check (char_length(drive_file_name) <= 255),
  drive_mime_type text not null default '' check (char_length(drive_mime_type) <= 120),
  guardian_consent boolean not null default false,
  publication_consent boolean not null default false,
  status text not null default 'pending' check (status in ('pending','approved','rejected','private')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  public_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists community_submissions_review_idx
  on public.community_submissions (status, submission_type, created_at desc);

alter table public.community_submissions enable row level security;

drop policy if exists "staff read community submissions" on public.community_submissions;
create policy "staff read community submissions"
  on public.community_submissions for select to authenticated
  using (public.is_staff());

drop policy if exists "staff update community submissions" on public.community_submissions;
create policy "staff update community submissions"
  on public.community_submissions for update to authenticated
  using (public.is_staff())
  with check (
    public.is_staff()
    and (status <> 'approved' or (guardian_consent = true and publication_consent = true))
  );

drop policy if exists "staff delete community submissions" on public.community_submissions;
create policy "staff delete community submissions"
  on public.community_submissions for delete to authenticated
  using (public.is_admin());

grant select, update on public.community_submissions to authenticated;
grant delete on public.community_submissions to authenticated;

-- No anonymous insert/select policy is intentionally created. Public submissions
-- must pass through the authenticated server-side Google Drive upload endpoint,
-- which will validate the file and create the metadata record using a service role.
