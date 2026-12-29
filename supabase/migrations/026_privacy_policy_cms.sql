-- Seed the public privacy policy as a normal CMS page so authorized staff can maintain it.
insert into public.content_items (kind,title,slug,summary,body,published)
values (
  'page_section',
  'Privacy policy',
  'privacy-policy',
  'Information about how GGSSC collects, uses, stores and protects personal information. This policy should be reviewed and approved by qualified privacy counsel before publication.',
  $$1. Who we are

Guru Gobind Singh Study Circle Canada ("GGSSC", "we") provides Sikh heritage education, youth programmes, events and community activities. This policy covers the GGSSC website, participant registration, community submissions and related staff systems.

Privacy contact: [Insert approved privacy contact, email and mailing address.]

2. Information collected

GGSSC may collect participant identity and contact information, including name, email, telephone, city and parent or guardian details where applicable. Registration may include date of birth (used to calculate age), optional gender, event participation and attendance history, participant reference number, referral source and optional referral context.

Optional photos and recordings may be submitted for staff reference or community activities, including Dastaar appreciation photos and Shabad recordings. Submission for review is not permission for public display. Technical information may include IP address, approximate country and city, pages visited, timestamps and a pseudonymous browser identifier used for repeat-visit counts. Cloudflare Turnstile may process security verification data.

3. Purposes

GGSSC uses information to administer registrations and events, communicate requested updates, calculate age, support instructors and staff with programme logistics, identify returning participants, moderate submissions, maintain security, prevent abuse, troubleshoot services and understand website usage.

4. Returning participants and email verification

Returning-participant matching should use a one-time code sent to the email address associated with the participant record. Existing participant details must not be disclosed or pre-filled until the code is successfully verified. Codes should expire, be rate-limited and not be stored in readable form.

5. Photos, recordings and publication

Pending submissions remain private and may be previewed by authorized reviewers. Staff may approve, keep private or reject them. Only approved items with the required separate publication permission may appear publicly. Optional participant reference photos are for authorized staff use only unless separate permission is obtained for another use.

For children and youth, GGSSC must confirm age-appropriate consent, when parent or guardian authorization is required, how the young person's views are considered, and how consent may be withdrawn. The policy must describe any use in newsletters, event communications or social media.

6. Sharing and service providers

Information may be accessed by authorized GGSSC administrators, instructors and staff who need it for their duties. Service providers may process information on GGSSC's behalf, including Supabase (hosting/database), Google Drive (file storage), Cloudflare Turnstile (security verification) and IPGeolocation.io (approximate IP location). GGSSC must verify provider contracts, data locations, subprocessors and cross-border processing. GGSSC does not intend to sell participant personal information. Disclosures may also occur where required or permitted by law.

7. IP addresses, analytics and local storage

The website may record IP addresses and estimate country and city from them. This location is approximate and can be inaccurate due to VPNs, mobile networks or ISP routing. A random browser identifier may be stored in local storage to count repeat visits from the same browser; it does not identify a person. GGSSC should confirm retention, access, opt-out arrangements and any other cookies or tracking technologies.

8. Security and access

GGSSC uses administrative, technical and physical safeguards, role-based access and need-to-know restrictions. Participant photos and media should not be stored in public repositories or public folders. No online system can be guaranteed completely secure.

9. Retention and deletion

Information should be retained only as long as reasonably required for stated purposes, legal obligations, safety and dispute resolution. GGSSC must approve retention periods for participant records, date of birth, contact details, photos, recordings, rejected submissions, IP and analytics logs, verification records and backups, and document how deletion requests are handled.

10. Individual choices and requests

Subject to applicable law, participants or authorized representatives may request access or correction, withdraw optional communication or publication consent, ask questions or request deletion where appropriate. Contact [approved privacy contact and request process]. Some records may need to be retained for legal or legitimate purposes.

11. Children and youth

This policy should explain information collected from minors, parent or guardian involvement and consent, programme-safety purposes, and how a child or guardian can raise a concern. GGSSC should collect only information reasonably necessary and avoid unrelated use of participant photos.

12. Updates and complaints

This policy should show an effective date and summarize material changes. Contact [privacy contact]. The final version should identify applicable privacy regulator(s) and complaint escalation route after legal review.

13. Review before publication

Confirm applicable federal and provincial privacy laws, consent rules for minors, necessity of date-of-birth and gender collection, retention periods, provider contracts and data locations, access/correction/deletion processes, breach response, complaint handling, IP analytics and the approved privacy contact. This policy must be reviewed by qualified privacy counsel before it is treated as final.$$,
  false
)
on conflict (slug) do nothing;
