-- Seed the WhatsApp Channel page setting so staff can edit it from Staff Portal > Pages.
-- This uses the same existing public invite URL that the homepage previously used as a fallback.
insert into public.content_items (kind, title, slug, summary, body, published)
values (
  'page_section',
  'GGSSC WhatsApp Channel',
  'whatsapp-channel',
  'Official GGSSC WhatsApp Channel invitation link.',
  'https://chat.whatsapp.com/KifrU0C76xG0Ev2dCe7uyJ',
  true
)
on conflict (slug) do nothing;
