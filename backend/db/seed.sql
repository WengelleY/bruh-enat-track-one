-- Seed data. Every number marked verified = false MUST be called and checked before the demo.
-- Services are only inserted into an EMPTY table, so running setup again never wipes
-- reports or staff that point at them. Edit services directly in the database after that.
INSERT INTO services (name, category, region, phone, address, languages, notes, verified, last_verified)
SELECT * FROM (VALUES
 ('Police emergency', 'police', 'national', '991', NULL, 'Amharic', 'Emergency, 24 hours', false, NULL),
 ('EWLA legal aid hotline', 'legal', 'national', '7711', NULL, 'Amharic, Afaan Oromo, Tigrinya', 'Free, toll-free legal advice for women (Ethiopian Women Lawyers Association)', true, '2026-12-03'),
 ('MSI (Marie Stopes) hotline', 'health', 'national', '8044', NULL, NULL, 'Sexual and reproductive health. One source says 8044, another 8844: confirm', false, NULL),
 ('EliDA', 'hotline', 'national', '9043', NULL, NULL, 'Confirm service and hours', false, NULL),
 ('Anti-trafficking hotline', 'hotline', 'national', '8797', NULL, NULL, 'Confirm service and hours', false, NULL),
 ('[One-stop centre name]', 'one_stop', 'Addis Ababa', NULL, '[Address]', NULL, 'Health, police and counselling in one place: add real centres', false, NULL::date)
) AS v(name, category, region, phone, address, languages, notes, verified, last_verified)
WHERE NOT EXISTS (SELECT 1 FROM services);

INSERT INTO info_pages (slug, title, body) VALUES
 ('what-is-gbv', 'What counts as gender-based violence',
  'Gender-based violence includes physical violence (hitting, pushing, choking), sexual violence (any sexual act without consent, including by a husband or partner), emotional abuse (threats, insults, controlling who you see), and economic abuse (taking your money, stopping you from working). None of it is your fault.'),
 ('legal-help', 'Getting free legal help',
  'The Ethiopian Women Lawyers Association (EWLA) runs a free, toll-free hotline: 7711. It gives legal advice in Amharic, Afaan Oromo and Tigrinya. You can call without giving your name.'),
 ('after-sexual-assault', 'After a sexual assault',
  'Try to get medical care as soon as possible, ideally within 72 hours, even if you have no visible injuries. Health workers can treat injuries and give medicine to prevent pregnancy and some infections. A one-stop centre offers health care, police and counselling in one place. Keeping clothes unwashed can help as evidence, but your health and safety come first.'),
 ('reporting-to-police', 'Reporting to the police',
  'You can report to any police station or call 991 in an emergency. You can bring someone you trust. Reporting is your choice; you can also get health care or legal advice without reporting.'),
 ('safety-planning', 'Making a safety plan',
  'A safety plan can include: a trusted person who knows a code word, copies of important documents (ID, birth certificates) kept somewhere safe, some money and a phone charger in a bag you can grab, and knowing where you could go in an emergency.'),
 ('using-this-site', 'How this site keeps you safe',
  'Tap Exit or press Esc three times to leave quickly. Reports are anonymous; you get a case code instead of giving your name. Recordings are encrypted and saved online, not in your phone gallery.')
ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, body = EXCLUDED.body;
