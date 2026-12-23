-- Add verified GGSSC learning material and richer programme descriptions.
update public.content_items
set summary = 'GGSSC uses Multimedia Fast Track Teaching to help children and Sikh teens connect with Sikh heritage through engaging presentations and speakers.',
    body = 'Courses are free for the sangat. Hosting Gurdwaras arrange langar, audio-video equipment, prizes and gifts for participating children. For distant locations, travel and accommodation arrangements for the presenter team may also be needed.'
where slug = 'learning-programmes' and kind = 'course';

update public.content_items
set summary = 'Explore Sikh heritage learning and the GGSSC syllabus on Sikh virtues, values and their practical meanings.',
    body = 'The learning syllabus introduces values such as Sach (truth), Santokh (contentment), Dayaa (compassion), Nimrata (humility), Seva (selfless service) and other concepts through practical examples.'
where slug = 'study-resources' and kind = 'course';

update public.content_items
set summary = 'Discover community activities including Weekly Kirtan, Nagar Kirtan participation, youth Q&A sessions, workshops and online crash courses.',
    body = 'Activities are organized periodically depending on sevadaar availability and community initiatives.'
where slug = 'events-community' and kind = 'course';

insert into public.content_items (kind,title,slug,summary,body,published)
values (
  'resource',
  'Sikh virtues & values — GGSSC learning syllabus',
  'sikh-virtues-values-syllabus',
  'A GGSSC syllabus introducing Sikh virtues and values, their practical meanings, and example learning scenarios.',
  'https://www.ggssc.ca/_files/ugd/0f56a1_cc7d5f3729204654b595b108f3d57e71.pdf',
  true
)
on conflict (slug) do update
set kind = excluded.kind,
    title = excluded.title,
    summary = excluded.summary,
    body = excluded.body,
    published = true,
    updated_at = now();
