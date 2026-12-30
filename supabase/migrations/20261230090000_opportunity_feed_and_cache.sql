-- Batch G2.1 (MAT-27A / ADR 0016):
-- 1. Tabel katalog publik terkurasi & komunitas opt-in `public.opportunity_feed` (0 PII).
-- 2. Tabel cache pencarian resmi server-only `public.opportunity_search_cache` (TTL 6-12 jam).
-- 3. RLS ketat: baca aktif untuk anon/authenticated pada opportunity_feed; seluruh tulis hanya service_role.
-- 4. Seed idempoten 34 program & jalur magang resmi Indonesia lintas 9 bidang (IT & non-IT).

create table if not exists public.opportunity_feed (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  company text not null,
  domain text not null check (
    domain in (
      'teknologi', 'data', 'desain', 'pemasaran', 'keuangan',
      'sdm', 'bisnis', 'hukum', 'teknik', 'lainnya'
    )
  ),
  location text not null default 'Indonesia',
  work_mode text not null default 'tidak_disebutkan' check (
    work_mode in ('remote', 'hybrid', 'onsite', 'tidak_disebutkan')
  ),
  program_type text not null default 'mandiri' check (
    program_type in ('mandiri', 'wajib_kuliah', 'program_resmi', 'tidak_jelas')
  ),
  min_semester smallint check (min_semester is null or min_semester between 1 and 14),
  min_gpa numeric(3,2) check (min_gpa is null or (min_gpa >= 0 and min_gpa <= 4)),
  duration_months numeric(4,1) check (duration_months is null or duration_months > 0),
  majors text[] not null default '{}',
  skills text[] not null default '{}',
  required_documents text[] not null default array['cv']::text[],
  deadline date,
  source_platform text not null,
  source_url text,
  source_type text not null check (
    source_type in ('curated', 'community_optin', 'google_cse')
  ),
  description text not null,
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_opportunity_feed_active_domain
  on public.opportunity_feed (is_active, domain, deadline);

create index if not exists idx_opportunity_feed_source_type
  on public.opportunity_feed (source_type, is_active);

create index if not exists idx_opportunity_feed_expires_at
  on public.opportunity_feed (expires_at)
  where expires_at is not null;

drop trigger if exists opportunity_feed_updated_at on public.opportunity_feed;
create trigger opportunity_feed_updated_at
  before update on public.opportunity_feed
  for each row execute function public.set_updated_at();

alter table public.opportunity_feed enable row level security;

drop policy if exists opportunity_feed_select_active on public.opportunity_feed;
create policy opportunity_feed_select_active on public.opportunity_feed
  for select
  to authenticated, anon
  using (is_active = true and (expires_at is null or expires_at > now()));

revoke insert, update, delete on public.opportunity_feed from anon, authenticated;

-- Cache pencarian Google CSE (server-only, 0 PII)
create table if not exists public.opportunity_search_cache (
  id uuid primary key default gen_random_uuid(),
  query_hash text not null unique,
  query_text text not null,
  provider text not null default 'google_cse',
  items jsonb not null default '[]'::jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_opportunity_search_cache_expires
  on public.opportunity_search_cache (expires_at);

alter table public.opportunity_search_cache enable row level security;
revoke all on public.opportunity_search_cache from anon, authenticated;

-- Perluasan aditif purge_expired_data() untuk membersihkan cache pencarian kedaluwarsa
create or replace function public.purge_expired_data()
returns jsonb
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_poster_paths text[] := array[]::text[];
  v_llm_usage integer := 0;
  v_audit_logs integer := 0;
  v_search_cache integer := 0;
begin
  select coalesce(array_agg(name), array[]::text[])
    into v_poster_paths
    from storage.objects
   where bucket_id = 'posters'
     and created_at < now() - interval '1 hour';

  delete from public.llm_usage
   where created_at < now() - interval '90 days';
  get diagnostics v_llm_usage = row_count;

  delete from public.audit_logs
   where created_at < now() - interval '90 days';
  get diagnostics v_audit_logs = row_count;

  delete from public.opportunity_search_cache
   where expires_at < now();
  get diagnostics v_search_cache = row_count;

  return jsonb_build_object(
    'expired_poster_paths', to_jsonb(v_poster_paths),
    'llm_usage_deleted', v_llm_usage,
    'audit_logs_deleted', v_audit_logs,
    'search_cache_deleted', v_search_cache
  );
end;
$$;

revoke all on function public.purge_expired_data() from public, anon, authenticated;
grant execute on function public.purge_expired_data() to service_role;

-- ===== Seed idempoten 34 program & jalur magang resmi Indonesia (IT & non-IT) =====
-- Seluruh tautan mengarah ke halaman karir/magang resmi perusahaan & portal publik Indonesia.
-- Kunci majors & skills 100% mengikuti schema/skills_taxonomy.yaml.

insert into public.opportunity_feed (
  slug, title, company, domain, location, work_mode, program_type,
  min_semester, min_gpa, duration_months, majors, skills, required_documents,
  deadline, source_platform, source_url, source_type, description
)
values
  -- ======================== TEKNOLOGI (6) ========================
  (
    'curated-telkom-digistar-software-engineer',
    'Software Engineer Intern (Digistar / Magenta)',
    'PT Telkom Indonesia (Persero) Tbk',
    'teknologi', 'Jakarta / Bandung', 'hybrid', 'program_resmi',
    5, 3.00, 6.0,
    array['teknik informatika', 'rekayasa perangkat lunak', 'teknik komputer'],
    array['javascript', 'typescript', 'react', 'node.js', 'git', 'rest api'],
    array['cv', 'transkrip', 'surat_pengantar', 'ktm'],
    null, 'Magenta BUMN', 'https://magenta.bumn.go.id/', 'curated',
    'Program magang resmi Telkom Indonesia jalur Magenta BUMN untuk pengembangan aplikasi web dan layanan digital. Terbuka bagi mahasiswa aktif minimal semester 5 dengan IPK minimal 3,00. Menguasai dasar JavaScript/TypeScript, React atau Node.js, REST API, dan Git. Durasi 6 bulan (hybrid Jakarta/Bandung). Siapkan CV, transkrip nilai, KTM, dan surat pengantar kampus.'
  ),
  (
    'curated-goto-backend-engineer-intern',
    'Backend Software Engineer Intern',
    'GoTo Group (Tokopedia & Gojek)',
    'teknologi', 'Jakarta Selatan', 'hybrid', 'mandiri',
    5, 3.00, 6.0,
    array['teknik informatika', 'rekayasa perangkat lunak', 'teknik komputer'],
    array['golang', 'java', 'sql', 'rest api', 'docker', 'git'],
    array['cv', 'transkrip', 'portofolio'],
    null, 'Karir Resmi', 'https://www.gotocompany.com/careers', 'curated',
    'Magang Backend Engineer di ekosistem GoTo Group untuk membangun layanan skala besar dan integrasi API. Cocok bagi mahasiswa semester 5 ke atas jurusan Teknik Informatika atau serumpun dengan pemahaman Golang/Java, SQL, REST API, Docker, dan Git. Durasi 6 bulan sistem hybrid di Jakarta Selatan. Lampirkan CV, transkrip, dan tautan repositori proyek.'
  ),
  (
    'curated-glints-frontend-web-intern',
    'Frontend Developer Intern',
    'Katalog Magang Frontend Indonesia (Glints)',
    'teknologi', 'Jakarta / Remote', 'remote', 'mandiri',
    4, 2.75, 4.0,
    array['teknik informatika', 'rekayasa perangkat lunak', 'manajemen informatika'],
    array['html/css', 'javascript', 'typescript', 'react', 'tailwind css', 'git'],
    array['cv', 'portofolio'],
    null, 'Glints', 'https://glints.com/id/lowongan-kerja?jobTypes=INTERNSHIP&keyword=frontend', 'curated',
    'Jalur lowongan magang Frontend Developer di perusahaan teknologi Indonesia melalui portal Glints. Terbuka bagi mahasiswa aktif mulai semester 4 yang terbiasa membangun antarmuka web responsif menggunakan HTML/CSS, JavaScript/TypeScript, React, Tailwind CSS, dan Git. Tersedia banyak opsi remote atau hybrid dengan durasi 3 sampai 6 bulan. Siapkan CV dan portofolio proyek web.'
  ),
  (
    'curated-shopee-mobile-developer-intern',
    'Mobile App Developer Intern (Android / Flutter)',
    'Shopee Indonesia',
    'teknologi', 'Jakarta Selatan', 'onsite', 'mandiri',
    5, 3.00, 6.0,
    array['teknik informatika', 'rekayasa perangkat lunak', 'teknik komputer'],
    array['kotlin', 'flutter', 'dart', 'rest api', 'git'],
    array['cv', 'portofolio', 'transkrip'],
    null, 'Karir Resmi', 'https://careers.shopee.co.id/', 'curated',
    'Kesempatan magang Mobile Developer di Shopee Indonesia untuk terlibat dalam pengembangan fitur aplikasi bergerak. Diperuntukkan bagi mahasiswa aktif minimal semester 5 dengan IPK minimal 3,00 yang menguasai Kotlin atau Flutter/Dart, integrasi REST API, serta Git. Durasi magang 6 bulan (onsite Jakarta Selatan). Siapkan CV, transkrip, dan portofolio aplikasi.'
  ),
  (
    'curated-traveloka-qa-automation-intern',
    'Quality Assurance (QA) & Testing Intern',
    'Traveloka Indonesia',
    'teknologi', 'Tangerang (BSD)', 'hybrid', 'mandiri',
    5, 3.00, 6.0,
    array['teknik informatika', 'rekayasa perangkat lunak', 'manajemen informatika'],
    array['software testing', 'javascript', 'sql', 'git', 'problem solving'],
    array['cv', 'transkrip'],
    null, 'Karir Resmi', 'https://www.traveloka.com/en-id/careers', 'curated',
    'Magang Quality Assurance di Traveloka untuk menyusun skenario pengujian, uji regresi web/mobile, dan otomasi tes. Terbuka bagi mahasiswa aktif minimal semester 5 jurusan Informatika/Sistem Informasi dengan IPK minimal 3,00 yang paham dasar software testing, SQL, JavaScript, dan berpikir sistematis. Durasi 6 bulan (hybrid Tangerang BSD).'
  ),
  (
    'curated-bca-it-network-support-intern',
    'IT Infrastructure & Cyber Security Intern',
    'PT Bank Central Asia Tbk (BCA)',
    'teknologi', 'Jakarta Pusat', 'onsite', 'program_resmi',
    5, 3.00, 6.0,
    array['teknik informatika', 'teknik komputer', 'keamanan siber', 'teknik elektro'],
    array['jaringan komputer', 'linux', 'cybersecurity', 'sql', 'problem solving'],
    array['cv', 'transkrip', 'surat_pengantar', 'ktm'],
    null, 'Karir Resmi', 'https://karir.bca.co.id/', 'curated',
    'Program magang IT Infrastruktur dan Keamanan Informasi di Bank BCA. Diperuntukkan bagi mahasiswa aktif semester 5 ke atas jurusan Teknik Informatika, Teknik Komputer, atau Keamanan Siber dengan IPK minimal 3,00. Menguasai dasar jaringan komputer, Linux, keamanan siber, dan SQL. Durasi 6 bulan onsite di Jakarta Pusat.'
  ),

  -- ======================== DATA & AI (4) ========================
  (
    'curated-ruangguru-data-analyst-intern',
    'Data Analyst Intern',
    'Ruangguru (PT Ruang Raya Indonesia)',
    'data', 'Jakarta Selatan', 'hybrid', 'mandiri',
    5, 3.00, 4.0,
    array['sains data', 'statistika', 'matematika', 'teknik informatika', 'teknik industri'],
    array['sql', 'python', 'excel', 'data analysis', 'tableau', 'data visualization'],
    array['cv', 'portofolio', 'transkrip'],
    null, 'Karir Resmi', 'https://career.ruangguru.com/', 'curated',
    'Magang Data Analyst di Ruangguru untuk menganalisis metrik pembelajaran, menyusun dasbor operasional, dan memberi rekomendasi berbasis data. Terbuka bagi mahasiswa semester 5 ke atas jurusan Sains Data, Statistika, Matematika, Informatika, atau Teknik Industri dengan IPK minimal 3,00. Menguasai SQL, Excel, Python, dan Tableau/visualisasi data. Durasi 4 sampai 6 bulan (hybrid Jakarta Selatan).'
  ),
  (
    'curated-telkom-ai-machine-learning-intern',
    'Data Science & Machine Learning Intern',
    'PT Telkom Indonesia (Digital Business)',
    'data', 'Bandung / Jakarta', 'hybrid', 'program_resmi',
    5, 3.20, 6.0,
    array['sains data', 'teknik informatika', 'statistika', 'matematika'],
    array['python', 'pandas', 'machine learning', 'sql', 'statistika', 'git'],
    array['cv', 'portofolio', 'transkrip', 'surat_pengantar'],
    null, 'Magenta BUMN', 'https://magenta.bumn.go.id/', 'curated',
    'Program magang Data Science & Machine Learning di ekosistem digital Telkom Indonesia (jalur Magenta BUMN). Terbuka bagi mahasiswa aktif minimal semester 5 dengan IPK minimal 3,20 yang familiar dengan Python, Pandas, Machine Learning, SQL, dan Statistika. Durasi 6 bulan hybrid Bandung/Jakarta. Sertakan CV, transkrip, surat pengantar, dan portofolio notebook/proyek.'
  ),
  (
    'curated-shopee-bi-analyst-intern',
    'Business Intelligence (BI) Intern',
    'Shopee Indonesia',
    'data', 'Jakarta Selatan', 'onsite', 'mandiri',
    5, 3.10, 6.0,
    array['sains data', 'statistika', 'teknik industri', 'manajemen', 'teknik informatika'],
    array['sql', 'excel', 'power bi', 'data analysis', 'data visualization'],
    array['cv', 'transkrip'],
    null, 'Karir Resmi', 'https://careers.shopee.co.id/', 'curated',
    'Magang Business Intelligence di Shopee Indonesia untuk mengolah data transaksi, memantau performa kampanye, dan menyajikan laporan analitik ke tim bisnis. Cocok bagi mahasiswa aktif minimal semester 5 (IPK minimal 3,10) yang mahir SQL, Excel, Power BI/Tableau, dan analitik data. Durasi 6 bulan onsite di Jakarta Selatan.'
  ),
  (
    'curated-mandiri-risk-analytics-intern',
    'Risk & Credit Data Analytics Intern',
    'PT Bank Mandiri (Persero) Tbk',
    'data', 'Jakarta Selatan', 'onsite', 'program_resmi',
    6, 3.20, 6.0,
    array['statistika', 'matematika', 'ilmu ekonomi', 'sains data', 'keuangan dan perbankan'],
    array['sql', 'python', 'excel', 'statistika', 'analisis keuangan'],
    array['cv', 'transkrip', 'surat_pengantar', 'ktm'],
    null, 'Karir Resmi', 'https://www.bankmandiri.co.id/web/guest/mandiri-career', 'curated',
    'Jalur magang analitik risiko dan data perbankan di Bank Mandiri. Terbuka bagi mahasiswa aktif minimal semester 6 jurusan Statistika, Matematika, Sains Data, atau Ilmu Ekonomi dengan IPK minimal 3,20. Menguasai SQL, Python/Excel tingkat lanjut, statistika, dan pemahaman dasar analisis keuangan. Durasi 6 bulan di Jakarta Selatan.'
  ),

  -- ======================== DESAIN & KREATIF (4) ========================
  (
    'curated-dealls-uiux-designer-intern',
    'UI/UX Designer Intern',
    'Katalog Magang UI/UX Indonesia (Dealls)',
    'desain', 'Jakarta / Remote', 'hybrid', 'mandiri',
    4, 2.80, 4.0,
    array['desain komunikasi visual', 'desain produk', 'teknik informatika', 'ilmu komunikasi'],
    array['figma', 'ui/ux design', 'desain grafis', 'komunikasi', 'kerja tim'],
    array['cv', 'portofolio'],
    null, 'Dealls', 'https://dealls.com/loker?employmentTypes=internship&search=ui+ux', 'curated',
    'Jalur lowongan magang UI/UX Designer di startup dan perusahaan digital Indonesia melalui Dealls. Cocok bagi mahasiswa aktif minimal semester 4 lintas jurusan DKV, Desain Produk, atau Informatika yang menguasai Figma, wireframing, prototyping, dan riset pengguna dasar. Tersedia pilihan hybrid dan remote berdurasi 3 sampai 6 bulan. Wajib melampirkan CV dan portofolio studi kasus.'
  ),
  (
    'curated-paragon-graphic-designer-intern',
    'Graphic & Brand Designer Intern',
    'ParagonCorp (Wardah, Emina, Kahf)',
    'desain', 'Jakarta Selatan', 'hybrid', 'mandiri',
    5, 3.00, 6.0,
    array['desain komunikasi visual', 'desain produk', 'film dan animasi', 'ilmu komunikasi'],
    array['adobe illustrator', 'photoshop', 'canva', 'desain grafis', 'kerja tim'],
    array['cv', 'portofolio', 'transkrip'],
    null, 'Karir Resmi', 'https://career.paragon-innovation.com/', 'curated',
    'Magang Graphic & Brand Designer di ParagonCorp untuk merancang aset kampanye visual merek kecantikan dan perawatan lokal. Terbuka bagi mahasiswa semester 5 ke atas jurusan DKV atau serumpun dengan IPK minimal 3,00 yang terampil memakai Adobe Illustrator, Photoshop, dan Canva. Durasi 6 bulan hybrid Jakarta Selatan. Wajib melampirkan portofolio desain.'
  ),
  (
    'curated-kompas-video-motion-intern',
    'Video Editor & Motion Graphics Intern',
    'Kompas Gramedia',
    'desain', 'Jakarta Pusat', 'hybrid', 'mandiri',
    5, 3.00, 4.0,
    array['film dan animasi', 'desain komunikasi visual', 'ilmu komunikasi'],
    array['adobe premiere pro', 'after effects', 'capcut', 'video editing', 'fotografi'],
    array['cv', 'portofolio', 'surat_pengantar'],
    null, 'Karir Resmi', 'https://careers.kompasgramedia.com/', 'curated',
    'Magang produksi video dan motion graphics di unit media digital Kompas Gramedia. Diperuntukkan bagi mahasiswa aktif minimal semester 5 jurusan Film & Animasi, DKV, atau Ilmu Komunikasi dengan IPK minimal 3,00. Menguasai Adobe Premiere Pro, After Effects, atau CapCut untuk konten vertikal dan editorial. Durasi 4 bulan hybrid Jakarta Pusat.'
  ),
  (
    'curated-tiket-product-designer-intern',
    'Product Design Intern',
    'tiket.com (Blibli Tiket)',
    'desain', 'Jakarta Barat', 'hybrid', 'mandiri',
    5, 3.00, 6.0,
    array['desain komunikasi visual', 'desain produk', 'teknik informatika'],
    array['figma', 'ui/ux design', 'problem solving', 'komunikasi'],
    array['cv', 'portofolio'],
    null, 'Karir Resmi', 'https://www.tiket.com/careers', 'curated',
    'Kesempatan magang Product Designer di tiket.com untuk ikut merancang alur pemesanan perjalanan, design system, dan uji kebergunaan bersama tim produk. Terbuka bagi mahasiswa aktif minimal semester 5 yang menguasai Figma, UI/UX Design, dan mampu menjelaskan proses berpikir desain di portofolio. Durasi 6 bulan hybrid Jakarta Barat.'
  ),

  -- ======================== PEMASARAN & KOMUNIKASI (5) ========================
  (
    'curated-paragon-digital-marketing-intern',
    'Digital Marketing & Brand Campaign Intern',
    'ParagonCorp (Paragon Internship Program)',
    'pemasaran', 'Jakarta Selatan', 'hybrid', 'mandiri',
    5, 3.00, 6.0,
    array['pemasaran', 'manajemen', 'ilmu komunikasi', 'bisnis digital'],
    array['digital marketing', 'social media management', 'meta ads', 'google analytics', 'copywriting'],
    array['cv', 'transkrip', 'portofolio'],
    null, 'Karir Resmi', 'https://career.paragon-innovation.com/', 'curated',
    'Program magang Digital Marketing di ParagonCorp untuk mengelola eksekusi kampanye digital, kolaborasi kreator, dan analisis performa iklan. Terbuka bagi mahasiswa aktif minimal semester 5 jurusan Pemasaran, Manajemen, Ilmu Komunikasi, atau Bisnis Digital dengan IPK minimal 3,00. Menguasai dasar digital marketing, Meta Ads, Google Analytics, dan copywriting. Durasi 6 bulan.'
  ),
  (
    'curated-unilever-social-media-brand-intern',
    'Social Media & Brand Marketing Intern',
    'PT Unilever Indonesia Tbk',
    'pemasaran', 'Tangerang (BSD)', 'hybrid', 'program_resmi',
    5, 3.20, 6.0,
    array['ilmu komunikasi', 'manajemen', 'pemasaran', 'bisnis digital'],
    array['social media management', 'copywriting', 'canva', 'riset pasar', 'bahasa inggris'],
    array['cv', 'transkrip'],
    null, 'Karir Resmi', 'https://careers.unilever.com/indonesia', 'curated',
    'Unilever Leadership Internship Programme (ULIP) bidang Pemasaran & Media Sosial untuk merancang strategi konsumen dan kampanye merek FMCG. Terbuka bagi mahasiswa semester 5 ke atas lintas jurusan Manajemen, Komunikasi, atau Pemasaran dengan IPK minimal 3,20, aktif berbahasa Inggris, serta paham riset pasar dan media sosial. Durasi 6 bulan hybrid Tangerang BSD.'
  ),
  (
    'curated-magenta-bumn-pr-corpcomm-intern',
    'Public Relations & Corporate Communication Intern',
    'Program Magang Humas BUMN (Magenta)',
    'pemasaran', 'Jakarta Pusat', 'onsite', 'program_resmi',
    5, 3.00, 6.0,
    array['ilmu komunikasi', 'hubungan internasional', 'sastra indonesia', 'sastra inggris'],
    array['public relations', 'media relations', 'copywriting', 'public speaking', 'event management'],
    array['cv', 'transkrip', 'surat_pengantar', 'ktm'],
    null, 'Magenta BUMN', 'https://magenta.bumn.go.id/', 'curated',
    'Jalur magang resmi Humas dan Komunikasi Korporat di perusahaan BUMN melalui portal Magenta FHCI. Cocok bagi mahasiswa aktif minimal semester 5 jurusan Ilmu Komunikasi, Hubungan Internasional, atau Sastra dengan IPK minimal 3,00. Terbiasa menyusun siaran pers, media relations, publikasi acara, dan presentasi. Durasi 6 bulan. Siapkan CV, transkrip, KTM, dan surat pengantar kampus.'
  ),
  (
    'curated-kompas-content-writer-editorial-intern',
    'Content Writer & SEO Editorial Intern',
    'Kompas Gramedia Digital',
    'pemasaran', 'Jakarta Pusat', 'hybrid', 'mandiri',
    4, 3.00, 4.0,
    array['ilmu komunikasi', 'sastra indonesia', 'sastra inggris', 'pemasaran'],
    array['copywriting', 'seo', 'jurnalistik', 'riset pasar', 'word'],
    array['cv', 'portofolio', 'surat_pengantar'],
    null, 'Karir Resmi', 'https://careers.kompasgramedia.com/', 'curated',
    'Magang Content Writer dan Editorial SEO di ekosistem media Kompas Gramedia. Terbuka bagi mahasiswa aktif minimal semester 4 jurusan Ilmu Komunikasi, Sastra Indonesia, atau Sastra Inggris yang gemar menulis artikel informatif, paham dasar SEO, riset topik, dan kaidah PUEBI. Durasi 4 bulan hybrid. Sertakan CV dan contoh tulisan atau blog.'
  ),
  (
    'curated-shopee-ecommerce-campaign-intern',
    'E-Commerce & Campaign Operations Intern',
    'Shopee Indonesia',
    'pemasaran', 'Jakarta Selatan', 'onsite', 'mandiri',
    5, 3.00, 6.0,
    array['manajemen', 'bisnis digital', 'pemasaran', 'ilmu komunikasi'],
    array['e-commerce', 'excel', 'digital marketing', 'komunikasi', 'manajemen waktu'],
    array['cv', 'transkrip'],
    null, 'Karir Resmi', 'https://careers.shopee.co.id/', 'curated',
    'Magang operasional kampanye dan pengelolaan mitra toko di Shopee Indonesia. Terbuka bagi mahasiswa aktif minimal semester 5 jurusan Manajemen, Bisnis Digital, atau Pemasaran dengan IPK minimal 3,00. Menguasai Excel (VLOOKUP/Pivot), paham ekosistem e-commerce, teliti, dan komunikatif. Durasi 6 bulan onsite Jakarta Selatan.'
  ),

  -- ======================== KEUANGAN, AKUNTANSI & PAJAK (4) ========================
  (
    'curated-pwc-tax-accounting-intern',
    'Tax & Accounting Advisory Intern',
    'PwC Indonesia',
    'keuangan', 'Jakarta Selatan', 'hybrid', 'mandiri',
    6, 3.20, 4.0,
    array['akuntansi', 'perpajakan', 'keuangan dan perbankan', 'ilmu ekonomi'],
    array['akuntansi', 'perpajakan', 'excel', 'analisis keuangan', 'bahasa inggris'],
    array['cv', 'transkrip', 'surat_pengantar'],
    null, 'Karir Resmi', 'https://www.pwc.com/id/en/careers.html', 'curated',
    'Program magang konsultasi perpajakan dan akuntansi di PwC Indonesia. Terbuka bagi mahasiswa semester 6 ke atas atau tingkat akhir jurusan Akuntansi, Perpajakan, atau Ilmu Ekonomi dengan IPK minimal 3,20. Menguasai dasar akuntansi, kepatuhan pajak Indonesia, Excel, serta bahasa Inggris aktif. Durasi 3 sampai 6 bulan hybrid Jakarta Selatan.'
  ),
  (
    'curated-ey-audit-assurance-intern',
    'Assurance & External Audit Intern',
    'EY Indonesia (Ernst & Young)',
    'keuangan', 'Jakarta Selatan', 'hybrid', 'mandiri',
    6, 3.20, 4.0,
    array['akuntansi', 'keuangan dan perbankan', 'manajemen'],
    array['audit', 'akuntansi', 'excel', 'problem solving', 'bahasa inggris'],
    array['cv', 'transkrip', 'surat_pengantar'],
    null, 'Karir Resmi', 'https://www.ey.com/en_id/careers', 'curated',
    'Magang Audit & Assurance di EY Indonesia untuk membantu pengujian laporan keuangan, dokumentasi kertas kerja audit, dan analisis akun klien lintas industri. Terbuka bagi mahasiswa minimal semester 6 jurusan Akuntansi dengan IPK minimal 3,20, teliti menggunakan Excel, dan siap bekerja dalam tim. Durasi 3 sampai 6 bulan.'
  ),
  (
    'curated-bri-finance-treasury-intern',
    'Finance, Accounting & Treasury Intern',
    'PT Bank Rakyat Indonesia (Persero) Tbk (BRI)',
    'keuangan', 'Jakarta Pusat', 'onsite', 'program_resmi',
    5, 3.00, 6.0,
    array['akuntansi', 'keuangan dan perbankan', 'manajemen', 'ilmu ekonomi'],
    array['akuntansi', 'analisis keuangan', 'excel', 'administrasi perkantoran'],
    array['cv', 'transkrip', 'surat_pengantar', 'ktm'],
    null, 'Karir Resmi', 'https://e-recruitment.bri.co.id/', 'curated',
    'Program magang Keuangan dan Perbendaharaan di Bank BRI (jalur magang kampus/Magenta). Terbuka bagi mahasiswa aktif minimal semester 5 jurusan Akuntansi, Keuangan & Perbankan, Manajemen, atau Ilmu Ekonomi dengan IPK minimal 3,00. Menguasai pembukuan dasar, analisis laporan keuangan, dan Excel. Durasi 6 bulan onsite.'
  ),
  (
    'curated-mandiri-corporate-finance-intern',
    'Financial Analyst & Corporate Banking Intern',
    'PT Bank Mandiri (Persero) Tbk',
    'keuangan', 'Jakarta Selatan', 'onsite', 'program_resmi',
    6, 3.20, 6.0,
    array['keuangan dan perbankan', 'akuntansi', 'ilmu ekonomi', 'manajemen'],
    array['analisis keuangan', 'excel', 'powerpoint', 'riset pasar', 'bahasa inggris'],
    array['cv', 'transkrip', 'surat_pengantar', 'ktm'],
    null, 'Karir Resmi', 'https://www.bankmandiri.co.id/web/guest/mandiri-career', 'curated',
    'Magang Financial Analyst & Corporate Banking di Bank Mandiri untuk mendukung riset industri, pemodelan keuangan sederhana, dan penyusunan materi presentasi kredit korporasi. Diperuntukkan bagi mahasiswa semester 6 ke atas dengan IPK minimal 3,20 yang mahir Excel, PowerPoint, dan analisis keuangan.'
  ),

  -- ======================== SDM & PSIKOLOGI (3) ========================
  (
    'curated-astra-hr-talent-acquisition-intern',
    'Human Resources & Talent Acquisition Intern',
    'PT Astra International Tbk',
    'sdm', 'Jakarta Utara', 'hybrid', 'mandiri',
    5, 3.00, 6.0,
    array['psikologi', 'manajemen', 'hukum', 'ilmu komunikasi'],
    array['manajemen sdm', 'komunikasi', 'excel', 'administrasi perkantoran', 'kerja tim'],
    array['cv', 'transkrip', 'surat_pengantar'],
    null, 'Karir Resmi', 'https://career.astra.co.id/', 'curated',
    'Magang Human Resources & Talent Acquisition di Astra International untuk membantu proses skrining kandidat, penjadwalan asesmen, employer branding kampus, dan administrasi SDM. Cocok bagi mahasiswa aktif minimal semester 5 jurusan Psikologi, Manajemen SDM, atau Ilmu Komunikasi dengan IPK minimal 3,00. Durasi 6 bulan hybrid Jakarta Utara.'
  ),
  (
    'curated-dealls-people-culture-intern',
    'People & Culture Operations Intern',
    'Katalog Magang HR & Rekrutmen (Dealls)',
    'sdm', 'Jakarta / Remote', 'hybrid', 'mandiri',
    5, 2.80, 4.0,
    array['psikologi', 'manajemen', 'administrasi publik', 'ilmu komunikasi'],
    array['manajemen sdm', 'google workspace', 'notion', 'komunikasi', 'manajemen waktu'],
    array['cv'],
    null, 'Dealls', 'https://dealls.com/loker?employmentTypes=internship&search=human+resources', 'curated',
    'Jalur magang People & Culture dan Rekrutmen di perusahaan teknologi serta agensi Indonesia melalui portal Dealls. Terbuka bagi mahasiswa semester 5 ke atas jurusan Psikologi, Manajemen, atau Administrasi yang rapi mengelola data kandidat dengan Google Workspace/Notion serta hangat berkomunikasi. Durasi 3 sampai 6 bulan.'
  ),
  (
    'curated-bni-learning-development-intern',
    'Learning & Organization Development Intern',
    'PT Bank Negara Indonesia (Persero) Tbk (BNI)',
    'sdm', 'Jakarta Pusat', 'onsite', 'program_resmi',
    5, 3.00, 6.0,
    array['psikologi', 'pendidikan', 'manajemen', 'ilmu komunikasi'],
    array['manajemen sdm', 'event management', 'powerpoint', 'public speaking', 'excel'],
    array['cv', 'transkrip', 'surat_pengantar', 'ktm'],
    null, 'Magenta BUMN', 'https://magenta.bumn.go.id/', 'curated',
    'Magang Learning & Development di BNI Corporate University untuk membantu penyusunan modul pelatihan pegawai, pengelolaan kelas pelatihan, dan evaluasi program pengembangan kompetensi. Cocok bagi mahasiswa semester 5 ke atas jurusan Psikologi, Pendidikan, atau Manajemen dengan IPK minimal 3,00.'
  ),

  -- ======================== BISNIS & OPERASIONAL (4) ========================
  (
    'curated-goto-business-development-intern',
    'Business Development & Partnership Intern',
    'GoTo Group (Gojek / Tokopedia)',
    'bisnis', 'Jakarta Selatan', 'hybrid', 'mandiri',
    5, 3.00, 6.0,
    array['manajemen', 'bisnis digital', 'ilmu ekonomi', 'teknik industri', 'ilmu komunikasi'],
    array['business development', 'sales', 'negosiasi', 'excel', 'powerpoint', 'komunikasi'],
    array['cv', 'transkrip'],
    null, 'Karir Resmi', 'https://www.gotocompany.com/careers', 'curated',
    'Magang Business Development & Kemitraan di GoTo Group untuk memetakan mitra potensial, menyiapkan proposal kerja sama, dan memantau capaian akuisisi merchant. Terbuka bagi mahasiswa aktif minimal semester 5 lintas jurusan Manajemen, Bisnis Digital, Ekonomi, atau Teknik Industri dengan IPK minimal 3,00 dan kemampuan negosiasi yang baik.'
  ),
  (
    'curated-unilever-supply-chain-intern',
    'Supply Chain & Logistics Intern',
    'PT Unilever Indonesia Tbk',
    'bisnis', 'Cikarang / Tangerang', 'onsite', 'program_resmi',
    5, 3.20, 6.0,
    array['teknik industri', 'manajemen', 'teknik mesin', 'teknik kimia'],
    array['supply chain', 'excel', 'data analysis', 'problem solving', 'bahasa inggris'],
    array['cv', 'transkrip'],
    null, 'Karir Resmi', 'https://careers.unilever.com/indonesia', 'curated',
    'Program magang Supply Chain di Unilever Indonesia untuk terlibat dalam perencanaan produksi, distribusi logistik, dan efisiensi rantai pasok FMCG. Terbuka bagi mahasiswa semester 5 ke atas jurusan Teknik Industri atau Manajemen Operasional dengan IPK minimal 3,20, mahir Excel, dan komunikatif dalam bahasa Inggris.'
  ),
  (
    'curated-traveloka-product-management-intern',
    'Product Management Intern',
    'Traveloka Indonesia',
    'bisnis', 'Tangerang (BSD)', 'hybrid', 'mandiri',
    5, 3.20, 6.0,
    array['teknik informatika', 'teknik industri', 'manajemen', 'bisnis digital', 'sains data'],
    array['product management', 'scrum', 'jira', 'data analysis', 'komunikasi', 'problem solving'],
    array['cv', 'portofolio', 'transkrip'],
    null, 'Karir Resmi', 'https://www.traveloka.com/en-id/careers', 'curated',
    'Magang Product Management di Traveloka untuk menyusun dokumen spesifikasi fitur (PRD), menganalisis funnel pengguna, dan berkolaborasi dengan tim engineering serta desain. Terbuka bagi mahasiswa semester 5 ke atas dari jurusan Informatika, Teknik Industri, Bisnis Digital, atau Manajemen dengan IPK minimal 3,20.'
  ),
  (
    'curated-grab-operations-project-intern',
    'Operations & Project Management Intern',
    'Grab Indonesia',
    'bisnis', 'Jakarta Selatan', 'hybrid', 'mandiri',
    5, 3.00, 6.0,
    array['manajemen', 'teknik industri', 'bisnis digital', 'administrasi publik'],
    array['project management', 'excel', 'google sheets', 'data analysis', 'problem solving'],
    array['cv', 'transkrip'],
    null, 'Karir Resmi', 'https://grab.careers/', 'curated',
    'Magang Operasional dan Manajemen Proyek di Grab Indonesia untuk membantu koordinasi inisiatif kota, pemantauan KPI operasional mitra, dan pelaporan mingguan. Diperuntukkan bagi mahasiswa aktif minimal semester 5 dengan IPK minimal 3,00 yang terbiasa mengelola spreadsheet, analisis data dasar, dan kerja lintas tim.'
  ),

  -- ======================== HUKUM & KEPATUHAN (2) ========================
  (
    'curated-deloitte-legal-compliance-intern',
    'Legal & Corporate Compliance Intern',
    'Deloitte Indonesia',
    'hukum', 'Jakarta Selatan', 'hybrid', 'mandiri',
    6, 3.25, 4.0,
    array['hukum'],
    array['legal drafting', 'riset hukum', 'bahasa inggris', 'word', 'komunikasi'],
    array['cv', 'transkrip', 'surat_pengantar'],
    null, 'Karir Resmi', 'https://www.deloitte.com/id/en/careers.html', 'curated',
    'Magang Legal & Corporate Compliance di Deloitte Indonesia untuk membantu riset peraturan usaha, peninjauan draf perjanjian korporasi, dan dokumentasi kepatuhan klien. Terbuka bagi mahasiswa aktif minimal semester 6 jurusan Ilmu Hukum dengan IPK minimal 3,25 serta kemampuan riset hukum dan bahasa Inggris tulis yang baik.'
  ),
  (
    'curated-karirhub-legal-admin-intern',
    'Legal Administration & Regulatory Intern',
    'Katalog Magang Hukum & Administrasi (Karirhub Kemnaker)',
    'hukum', 'Jakarta / Seluruh Indonesia', 'onsite', 'program_resmi',
    5, 3.00, 4.0,
    array['hukum', 'administrasi publik', 'hubungan internasional'],
    array['riset hukum', 'legal drafting', 'administrasi perkantoran', 'word', 'komunikasi'],
    array['cv', 'transkrip', 'surat_pengantar', 'ktm'],
    null, 'Karirhub Kemnaker', 'https://karirhub.kemnaker.go.id/', 'curated',
    'Jalur pemagangan resmi bidang hukum korporasi, tata kelola, dan administrasi perizinan melalui portal Karirhub Kemnaker RI. Cocok bagi mahasiswa aktif minimal semester 5 jurusan Hukum atau Administrasi Publik dengan IPK minimal 3,00. Siapkan CV, transkrip nilai, KTM, dan surat pengantar kampus.'
  ),

  -- ======================== TEKNIK & REKAYASA (2) ========================
  (
    'curated-astra-industrial-engineering-intern',
    'Industrial Engineering & Process Improvement Intern',
    'PT Astra International Tbk (Manufaktur)',
    'teknik', 'Jakarta Utara / Karawang', 'onsite', 'mandiri',
    6, 3.00, 6.0,
    array['teknik industri', 'teknik mesin', 'teknik elektro'],
    array['lean manufacturing', 'six sigma', 'autocad', 'excel', 'problem solving'],
    array['cv', 'transkrip', 'surat_pengantar', 'ktm'],
    null, 'Karir Resmi', 'https://career.astra.co.id/', 'curated',
    'Magang Teknik Industri dan perbaikan proses manufaktur di grup Astra untuk studi waktu kerja, efisiensi lini produksi (Lean/Kaizen), dan analisis kendali mutu. Terbuka bagi mahasiswa semester 6 ke atas jurusan Teknik Industri, Teknik Mesin, atau Teknik Elektro dengan IPK minimal 3,00.'
  ),
  (
    'curated-pertamina-energy-operations-intern',
    'Engineering & Energy Operations Intern (Magenta)',
    'PT Pertamina (Persero)',
    'teknik', 'Jakarta / Wilayah Operasi ID', 'onsite', 'program_resmi',
    6, 3.00, 6.0,
    array['teknik mesin', 'teknik elektro', 'teknik kimia', 'teknik industri', 'teknik lingkungan'],
    array['autocad', 'excel', 'problem solving', 'kerja tim', 'bahasa inggris'],
    array['cv', 'transkrip', 'surat_pengantar', 'ktm'],
    null, 'Magenta BUMN', 'https://magenta.bumn.go.id/', 'curated',
    'Program magang resmi bidang operasi teknik dan energi di Pertamina melalui jalur Magenta BUMN. Terbuka bagi mahasiswa aktif minimal semester 6 jurusan Teknik Mesin, Elektro, Kimia, Industri, atau Lingkungan dengan IPK minimal 3,00. Durasi 6 bulan onsite. Siapkan CV, transkrip, KTM, dan surat pengantar kampus.'
  )
on conflict (slug) do nothing;
