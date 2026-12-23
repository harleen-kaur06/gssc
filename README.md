# GGSSC Canada

Responsive React + Vite public website and Supabase-backed staff content portal.

## Local development
- Use Node.js 22 or newer.
- Copy `.env.example` to `.env` and set the Supabase project URL and publishable key (legacy anon key is supported).
- Run `npm install`, then `npm run dev`.

## Supabase setup
1. Run `supabase/migrations/001_initial_schema.sql` in the Supabase SQL Editor.
2. Keep public sign-ups disabled. Create/invite staff accounts through the Supabase dashboard only.
3. Create the first administrator in Supabase Authentication, then run the SQL below with that user's actual UUID:

```sql
insert into public.staff_roles (user_id, role)
values ('REPLACE_WITH_AUTH_USER_UUID', 'admin');
```

4. Staff sign in at `/staff`. Admins can create, edit and delete content. Editors can create and edit content but cannot delete content or manage staff roles.

## GitHub Pages deployment
1. In repository Settings → Pages, select **GitHub Actions** as the source.
2. In Settings → Secrets and variables → Actions → Variables, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Push to `main` to deploy. The Vite base path is configured for this repository's `/gssc/` Pages URL.

The Supabase publishable/anon key is designed for browser use only when Row Level Security is enabled and policies are correct. Never expose the `service_role` key or database password in a VITE variable, source file, or frontend build.

## Security and launch checklist
- RLS is enabled on application tables. Public visitors can read published content only.
- Staff permissions are enforced by database policies, not just UI controls.
- Staff accounts are provisioned by an administrator; no public staff registration.
- Do not collect children's personal or sensitive information in this initial release. Add guardian consent, safeguarding, privacy and data-retention controls before introducing child/student accounts or forms.
- Verify approved organisation content, contact details, privacy policy, accessibility and backups before launch.
- GitHub Pages does not provide configurable response security headers. Consider Cloudflare Pages or another host with custom headers for production.

This is an initial implementation, not a security certification or substitute for a pre-launch review.


## Automatic Supabase migrations

Every push to `main` runs the Supabase migration job before the website build and deployment. The migration job uses the GitHub Actions secrets `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD`, plus the repository variable `SUPABASE_PROJECT_ID`. Pending SQL files in `supabase/migrations/` are applied with the Supabase CLI. If migration application fails, the build and deployment are blocked.

Do not commit database passwords, personal access tokens, service-role keys, or other secrets to this repository.
