-- INTERNSYNC seed lokal (docs/04 §7). Jangan memakai data pribadi nyata.
-- Pengguna uji: uji@internsync.test (kata sandi lokal: password123, hanya untuk dev).

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values (
  '00000000-0000-0000-0000-000000000000',
  '11111111-1111-4111-8111-111111111111',
  'authenticated', 'authenticated', 'uji@internsync.test',
  crypt('password123', gen_salt('bf')), now(),
  '', '', '', '',
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"display_name":"Pengguna Uji"}'::jsonb,
  now(), now()
)
on conflict (id) do nothing;

insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
values (
  '11111111-1111-4111-8111-111111111112',
  '11111111-1111-4111-8111-111111111111',
  jsonb_build_object(
    'sub', '11111111-1111-4111-8111-111111111111',
    'email', 'uji@internsync.test',
    'email_verified', true
  ),
  'email',
  '11111111-1111-4111-8111-111111111111',
  now(), now(), now()
)
on conflict (id) do nothing;

insert into public.profiles (
  user_id, display_name, university_name, program_name, semester, gpa,
  interests, skills, documents_owned
)
values (
  '11111111-1111-4111-8111-111111111111', 'Pengguna Uji', 'Universitas Contoh',
  'Ilmu Komunikasi', 6, 3.45,
  array['public relations'], array['copywriting', 'canva'], array['cv']
)
on conflict (user_id) do nothing;

insert into public.consents (user_id, purpose, policy_version, granted)
values ('11111111-1111-4111-8111-111111111111', 'reminders', 'v1', true)
on conflict do nothing;

insert into public.postings (id, user_id, title, company, job_type, requirements, deadline, confirmed_at)
values
(
  '22222222-2222-4222-8222-222222222221',
  '11111111-1111-4111-8111-111111111111',
  'PR Intern', 'PT Contoh Komunikasi', 'mandiri',
  '{
    "position": {"value": "PR Intern", "status": "ditemukan", "confidence": 0.95,
                 "evidence": [{"quote": "PR Intern"}]},
    "company": {"value": "PT Contoh Komunikasi", "status": "ditemukan", "confidence": 0.9,
                "evidence": [{"quote": "PT Contoh Komunikasi"}]},
    "min_semester": {"value": 5, "status": "ditemukan", "confidence": 0.95,
                     "evidence": [{"quote": "minimal semester 5"}]},
    "accepted_majors": {"value": ["Ilmu Komunikasi"], "status": "ditemukan", "confidence": 0.9,
                        "evidence": [{"quote": "Ilmu Komunikasi"}]},
    "min_gpa": {"value": 3.0, "status": "ditemukan", "confidence": 0.9,
                "evidence": [{"quote": "IPK minimal 3,00"}]},
    "required_documents": {"value": ["cv", "portofolio"], "status": "ditemukan", "confidence": 0.9,
                           "evidence": [{"quote": "CV dan portofolio"}]},
    "required_skills": {"value": ["copywriting"], "status": "ditemukan", "confidence": 0.85,
                        "evidence": [{"quote": "copywriting"}]}
  }'::jsonb,
  current_date + 21, now()
),
(
  '22222222-2222-4222-8222-222222222222',
  '11111111-1111-4111-8111-111111111111',
  'Social Media Intern', 'Kreatif Nusantara', 'wajib_kuliah',
  '{
    "position": {"value": "Social Media Intern", "status": "ditemukan", "confidence": 0.95,
                 "evidence": [{"quote": "Social Media Intern"}]},
    "company": {"value": "Kreatif Nusantara", "status": "ditemukan", "confidence": 0.9,
                "evidence": [{"quote": "Kreatif Nusantara"}]},
    "work_mode": {"value": "hybrid", "status": "ditemukan", "confidence": 0.85,
                  "evidence": [{"quote": "hybrid"}]},
    "required_skills": {"value": ["canva", "social media management"], "status": "ditemukan",
                        "confidence": 0.85, "evidence": [{"quote": "Canva dan media sosial"}]}
  }'::jsonb,
  current_date + 35, now()
)
on conflict (id) do nothing;

insert into public.applications (id, user_id, posting_id, status, deadline)
values (
  '44444444-4444-4444-8444-444444444441',
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222221',
  'preparing',
  current_date + 21
)
on conflict (id) do nothing;

insert into public.tasks (
  id, user_id, application_id, title, description, due_date, status, source, template_key, sort_order
)
values
(
  '55555555-5555-4555-8555-555555555551',
  '11111111-1111-4111-8111-111111111111',
  '44444444-4444-4444-8444-444444444441',
  'Rapikan CV', 'Sesuaikan dengan posisi yang dilamar.', current_date + 14,
  'todo', 'template', 'siapkan_cv', 0
),
(
  '55555555-5555-4555-8555-555555555552',
  '11111111-1111-4111-8111-111111111111',
  '44444444-4444-4444-8444-444444444441',
  'Susun portofolio', 'Mulai dari templat portofolio.', current_date + 11,
  'todo', 'gap', 'document:portofolio', 1
)
on conflict (id) do nothing;
