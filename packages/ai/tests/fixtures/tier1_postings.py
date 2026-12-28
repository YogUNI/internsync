"""15 job-posting fixtures for Tier 1 (docs/10 3.3). Values are Indonesian samples."""

POSTINGS: list[dict[str, object]] = [
    {
        "name": "PR intern lengkap",
        "text": """Posisi: PR Intern
Perusahaan: PT Contoh Komunikasi
Lokasi: Jakarta Selatan
Bidang: Public Relations
Batas akhir: 20 November 2026
Durasi: 3 bulan
Mahasiswa minimal semester 5 dengan IPK minimal 3,00.
Jurusan: Ilmu Komunikasi
Dokumen: CV, portofolio, dan transkrip nilai.
Menguasai copywriting dan media relations.
Diutamakan pengalaman event management.""",
        "expected": {
            "position": "PR Intern",
            "company": "PT Contoh Komunikasi",
            "location": "Jakarta Selatan",
            "field_area": "Public Relations",
            "deadline": "2026-11-20",
            "duration_months": 3.0,
            "min_semester": 5,
            "min_gpa": 3.0,
            "accepted_majors": ["ilmu komunikasi"],
            "required_documents": ["cv", "portofolio", "transkrip"],
            "required_skills": ["copywriting", "media relations"],
            "preferred_skills": ["event management"],
        },
    },
    {
        "name": "social media remote",
        "text": """Posisi: Social Media Intern
Perusahaan: Kreatif Nusantara
Lokasi: Bandung (remote)
Batas akhir: 15/12/26
Semester 5 ke atas
IPK minimal 3,2
Jurusan Manajemen atau Ilmu Komunikasi
Keahlian: Canva, copywriting, social media management
Kemampuan public speaking menjadi nilai plus.""",
        "expected": {
            "company": "Kreatif Nusantara",
            "work_mode": "remote",
            "deadline": "2026-12-15",
            "min_semester": 5,
            "min_gpa": 3.2,
            "accepted_majors": ["manajemen", "ilmu komunikasi"],
            "required_skills": ["canva", "copywriting", "social media management"],
            "preferred_skills": ["public speaking"],
        },
    },
    {
        "name": "data analyst hybrid",
        "text": """Posisi: Data Analyst Intern
Perusahaan: PT Data Cerdas
Lokasi: Jakarta
Mulai: 1 Februari 2027
Batas akhir: 10 Januari 2027
Mahasiswa semester 6, IPK 3,50 dari 4.
Jurusan: Teknik Informatika
Menguasai SQL dan Python.
Hybrid, 2 hari di kantor.""",
        "expected": {
            "start_date": "2027-02-01",
            "deadline": "2027-01-10",
            "min_semester": 6,
            "min_gpa": 3.5,
            "accepted_majors": ["teknik informatika"],
            "required_skills": ["sql", "python"],
            "work_mode": "hybrid",
        },
    },
    {
        "name": "finance onsite",
        "text": """Posisi: Finance Intern
Perusahaan: PT Keuangan Sejahtera
Batas akhir: 30-11-2026
Minimal semester 6 dan IPK 3,25.
Lampirkan CV, transkrip nilai, dan surat pengantar.
Kontak: rekrutmen@keuangan.co.id
Onsite di kantor pusat.""",
        "expected": {
            "deadline": "2026-11-30",
            "min_semester": 6,
            "min_gpa": 3.25,
            "required_documents": ["cv", "transkrip", "surat_pengantar"],
            "contact": "rekrutmen@keuangan.co.id",
            "work_mode": "onsite",
        },
    },
    {
        "name": "graphic design portofolio",
        "text": """Posisi: Graphic Designer Intern
Perusahaan: CV Kreasi Visual
Batas akhir: 5 Desember 2026
Durasi: 3 bulan
Jurusan: Desain Komunikasi Visual
Portofolio wajib. Kirim CV dan portofolio.
Menguasai Figma, Photoshop, dan Canva.""",
        "expected": {
            "duration_months": 3.0,
            "accepted_majors": ["desain komunikasi visual"],
            "required_documents": ["portofolio", "cv"],
            "required_skills": ["figma", "photoshop", "canva"],
        },
    },
    {
        "name": "content writer wajib kuliah",
        "text": """Posisi: Content Writer Intern
Perusahaan: PT Kata Baik
Batas akhir: 30 November 2026
Program magang wajib kuliah untuk memenuhi tugas mata kuliah.
Mahasiswa tingkat akhir.
Menguasai copywriting.
Diutamakan memahami SEO.""",
        "expected": {
            "program_type": "wajib_kuliah",
            "min_semester": "akhir",
            "required_skills": ["copywriting"],
            "preferred_skills": ["seo"],
        },
    },
    {
        "name": "HR semester range",
        "text": """Posisi: HR Intern
Perusahaan: PT Sumber Daya
Lokasi: Jakarta
Batas akhir: 12 Desember 2026
Semester 5-7
Jurusan Manajemen atau Psikologi
Kemampuan komunikasi dan kerja tim.""",
        "expected": {
            "location": "Jakarta",
            "deadline": "2026-12-12",
            "min_semester": 5,
            "accepted_majors": ["manajemen", "psikologi"],
            "required_skills": ["komunikasi", "kerja tim"],
        },
    },
    {
        "name": "event duration range",
        "text": """Posisi: Event Intern
Perusahaan: PT Acara Kita
Batas akhir: 15/12/26
Durasi: 3-6 bulan
Menguasai event management.
Kemampuan public speaking diutamakan.""",
        "expected": {
            "deadline": "2026-12-15",
            "duration_months": 3.0,
            "required_skills": ["event management"],
            "preferred_skills": ["public speaking"],
        },
    },
    {
        "name": "marketing tanpa batas IPK",
        "text": """Posisi: Marketing Intern
Perusahaan: PT Pasar Luas
Batas akhir: 20 Januari 2027
Tanpa batas IPK.
Semester akhir.
Menguasai social media management dan Canva.""",
        "expected": {
            "deadline": "2027-01-20",
            "min_semester": "akhir",
            "required_skills": ["social media management", "canva"],
        },
        "missing": ["min_gpa"],
    },
    {
        "name": "IT support program resmi",
        "text": """Posisi: IT Support Intern
Perusahaan: PT Teknologi Andalan
Program magang resmi.
Batas akhir: 1 Januari 2027
Mahasiswa semester 4.
Jurusan Teknik Informatika.
Menguasai JavaScript dan SQL.
Onsite.""",
        "expected": {
            "program_type": "program_resmi",
            "deadline": "2027-01-01",
            "min_semester": 4,
            "accepted_majors": ["teknik informatika"],
            "required_skills": ["javascript", "sql"],
            "work_mode": "onsite",
        },
    },
    {
        "name": "english tutor mingguan",
        "text": """Posisi: English Tutor Intern
Perusahaan: PT Bahasa Cerdas
Batas akhir: 25 Desember 2026
Durasi: 6 minggu
Semester 3 ke atas
Menguasai bahasa inggris dan public speaking.
Remote.""",
        "expected": {
            "duration_months": 1.4,
            "min_semester": 3,
            "required_skills": ["bahasa inggris", "public speaking"],
            "work_mode": "remote",
        },
    },
    {
        "name": "admin dokumen",
        "text": """Posisi: Admin Intern
Perusahaan: PT Kantor Rapi
Batas akhir: 20 Des
Semester 4
Dokumen: CV, KTM, transkrip akademik.
Menguasai Word dan Excel.""",
        "expected": {
            "min_semester": 4,
            "required_documents": ["cv", "ktm", "transkrip"],
            "required_skills": ["word", "excel"],
        },
        "ambiguous": ["deadline"],
    },
    {
        "name": "UI UX hybrid",
        "text": """Posisi: UI/UX Intern
Perusahaan: PT Desain Digital
Batas akhir: 18 Desember 2026
Semester 5
IPK 3,5/4,00
Jurusan DKV
Menguasai Figma.
Portofolio wajib dikirim.
Hybrid.""",
        "expected": {
            "min_semester": 5,
            "min_gpa": 3.5,
            "accepted_majors": ["desain komunikasi visual"],
            "required_skills": ["figma"],
            "required_documents": ["portofolio"],
            "work_mode": "hybrid",
        },
    },
    {
        "name": "business development",
        "text": """Posisi: Business Development Intern
Perusahaan: PT Usaha Maju
Batas akhir: 1 Januari 2027
IPK minimal 3,0
Jurusan Manajemen
Menguasai Excel dan project management.""",
        "expected": {
            "deadline": "2027-01-01",
            "min_gpa": 3.0,
            "accepted_majors": ["manajemen"],
            "required_skills": ["excel", "project management"],
        },
    },
    {
        "name": "tanpa informasi",
        "text": "Lowongan magang dibutuhkan segera.",
        "expected": {},
        "missing": [
            "position",
            "company",
            "deadline",
            "min_semester",
            "min_gpa",
            "accepted_majors",
            "required_documents",
            "required_skills",
        ],
    },
]