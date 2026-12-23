-- Expand the GGSSC CMS to manage existing homepage sections and activities.
alter table public.content_items drop constraint if exists content_items_kind_check;
alter table public.content_items
  add constraint content_items_kind_check
  check (kind in ('course','resource','event','announcement','activity','page_section'));

insert into public.content_items (kind,title,slug,summary,body,published)
values
('page_section','A community that learns together.','about','Guru Gobind Singh Study Circle – Canada is a Panthic organization dedicated to helping children, Sikh teens and families connect with Sikh heritage and the teachings of Sri Guru Granth Sahib Ji.','Through multimedia presentations, engaging speakers and community-led activities, GGSSC makes Sikh history and values accessible, memorable and relevant to the next generation.',true),
('page_section','Making Sikh history come alive.','fast-track','Multimedia Fast Track Teaching uses engaging presentations and speakers to bring Sikh history and heritage to children and Sikh teens.','Courses are offered free for the sangat. Hosting Gurdwaras are asked to arrange langar, audio-video equipment, prizes and gifts for participating children. For distant locations, travel and accommodation arrangements for the presenter team may also be needed.',true),
('course','Learning programmes','learning-programmes','Multimedia Fast Track Teaching uses engaging presentations and speakers to bring Sikh history and heritage to children and Sikh teens.','',true),
('course','Study resources','study-resources','Online crash courses, Sikh heritage learning and value-based resources for continued learning at home and in the sangat.','',true),
('course','Events & community','events-community','Kirtan, Nagar Kirtan participation, youth gatherings, workshops and community initiatives.','',true),
('activity','Weekly Kirtan','weekly-kirtan','','',true),
('activity','Nagar Kirtan participation','nagar-kirtan-participation','','',true),
('activity','Sikh talent shows – SuperSikh','sikh-talent-shows-supersikh','','',true),
('activity','Interfaith group representation','interfaith-group-representation','','',true),
('activity','Dastaar-tying workshops','dastaar-tying-workshops','','',true),
('activity','Sehaj Paath groups','sehaj-paath-groups','','',true),
('activity','One-to-one counselling','one-to-one-counselling','','',true),
('activity','Youth Q&A sessions','youth-qa-sessions','','',true),
('activity','Sikh parenting workshops','sikh-parenting-workshops','','',true),
('activity','Sevadaar Gurmat picnics','sevadaar-gurmat-picnics','','',true),
('activity','Domestic violence workshops','domestic-violence-workshops','','',true),
('activity','International Youth Wing','international-youth-wing','','',true),
('activity','Canadian Youth Wing','canadian-youth-wing','','',true),
('activity','Online crash courses','online-crash-courses','','',true),
('activity','Baal Kavi Darbaars','baal-kavi-darbaars','','',true)
on conflict (slug) do nothing;
