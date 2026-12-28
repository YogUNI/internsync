"""10 independent Indonesian internship postings outside eval/golden/ (ENG-05 anti-overfitting).

Covers formats common in real Indonesian student internship searches:
markdown tables, IG posters, bilingual LinkedIn posts, campus circulars,
Google Forms / bit.ly application links, and multi-line bullet blocks.
"""

from __future__ import annotations

REGRESSION_POSTINGS: list[dict[str, object]] = [
    {
        "name": "tabel markdown kampus BUMN",
        "text": """| Keterangan | Detail |
| --- | --- |
| Posisi | Software Engineer Intern |
| Perusahaan | PT Nusantara Digital Mandiri |
| Lokasi | Bandung (Hybrid) |
| Durasi | 6 bulan |
| Mulai Magang | 3 Februari 2027 |
| Batas Pendaftaran | 15 Januari 2027 |
| Jurusan | Teknik Informatika, Rekayasa Perangkat Lunak |
| Keahlian | Python, SQL, Git |
| Nilai Tambah | Docker, FastAPI |
| Dokumen | CV, Transkrip Nilai, Surat Pengantar |
| Kontak | https://forms.gle/nusantaraIntern2027 |""",
        "expected": {
            "position": "Software Engineer Intern",
            "company": "PT Nusantara Digital Mandiri",
            "location": "Bandung",
            "work_mode": "hybrid",
            "duration_months": 6.0,
            "start_date": "2027-02-03",
            "deadline": "2027-01-15",
            "accepted_majors": ["teknik informatika", "rekayasa perangkat lunak"],
            "required_skills": ["python", "sql", "git"],
            "preferred_skills": ["docker", "fastapi"],
            "required_documents": ["cv", "transkrip", "surat_pengantar"],
            "contact": "https://forms.gle/nusantaraIntern2027",
        },
    },
    {
        "name": "poster IG startup kreatif",
        "text": """WE ARE HIRING! Graphic Design Intern @ Studio Kilau Kreatif
100% REMOTE | 4 Bulan
Terbuka untuk mahasiswa aktif min. semester 5 jurusan DKV atau Desain Produk
Skill wajib: Figma, Canva, Adobe Illustrator
Plus point: CapCut, Video Editing
Kirim CV & Portofolio sebelum 28 Februari 2027
Daftar sekarang: bit.ly/kilau-intern27""",
        "expected": {
            "position": "Graphic Design Intern",
            "work_mode": "remote",
            "duration_months": 4.0,
            "min_semester": 5,
            "accepted_majors": ["desain komunikasi visual", "desain produk"],
            "required_skills": ["figma", "canva", "adobe illustrator"],
            "preferred_skills": ["capcut", "video editing"],
            "required_documents": ["cv", "portofolio"],
            "deadline": "2027-02-28",
            "contact": "bit.ly/kilau-intern27",
        },
    },
    {
        "name": "lowongan paragraf teknik mesin dengan noise usia dan daftar online",
        "text": (
            "PT Baja Karya Utama membuka kesempatan magang untuk posisi "
            "Manufacturing Intern di Bekasi (Onsite).\n"
            "Pendaftaran online dibuka paling lambat 10 Maret 2027 melalui "
            "https://karir.bajakarya.example.id/apply.\n"
            "Kualifikasi:\n"
            "- Usia maksimal 24 tahun, mahasiswa tingkat akhir Teknik Mesin "
            "atau Teknik Industri\n"
            "- IPK minimal 3,10\n"
            "- Menguasai AutoCAD dan SolidWorks\n"
            "- Diutamakan memahami Lean Manufacturing\n"
            "Durasi magang 5 bulan, mulai magang 1 April 2027. "
            "Lampirkan CV, KTM, dan transkrip nilai."
        ),
        "expected": {
            "position": "Manufacturing Intern",
            "company": "PT Baja Karya Utama",
            "work_mode": "onsite",
            "deadline": "2027-03-10",
            "min_semester": "akhir",
            "accepted_majors": ["teknik mesin", "teknik industri"],
            "min_gpa": 3.1,
            "required_skills": ["autocad", "solidworks"],
            "preferred_skills": ["lean manufacturing"],
            "duration_months": 5.0,
            "start_date": "2027-04-01",
            "required_documents": ["cv", "ktm", "transkrip"],
            "contact": "https://karir.bajakarya.example.id/apply",
        },
    },
    {
        "name": "bilingual linkedin data analytics",
        "text": """Position: Business Intelligence Intern
Company: PT Analitik Raya
Location: Jakarta Pusat (WFO)
Application Deadline: 22 January 2027
Start Date: 15 February 2027
Duration: 6 months
Requirements:
- Active student min. semester 6 majoring in Statistika or Sains Data
- GPA min 3.25
- Proficient in SQL, Tableau, and Power BI
- Nice to have: Python
Submit your CV and transcript via s.id/bi-intern-2027""",
        "expected": {
            "position": "Business Intelligence Intern",
            "company": "PT Analitik Raya",
            "location": "Jakarta Pusat",
            "work_mode": "onsite",
            "deadline": "2027-01-22",
            "start_date": "2027-02-15",
            "duration_months": 6.0,
            "min_semester": 6,
            "accepted_majors": ["statistika", "sains data"],
            "min_gpa": 3.25,
            "required_skills": ["sql", "tableau", "power bi"],
            "preferred_skills": ["python"],
            "required_documents": ["cv", "transkrip"],
            "contact": "s.id/bi-intern-2027",
        },
    },
    {
        "name": "hukum korporat blok kualifikasi multi-baris",
        "text": """LOWONGAN MAGANG: Legal Intern
Perusahaan: Firma Hukum Pratama & Rekan
Penempatan: Jakarta Selatan (Hybrid)
Program magang mandiri selama 3 bulan.
Batas pengiriman berkas: 5 Februari 2027.

Kualifikasi:
- Mahasiswa aktif minimal semester 6 jurusan Ilmu Hukum
- IPK minimal 3,30
- Terbiasa dengan legal drafting dan riset hukum
- Kemampuan bahasa Inggris aktif menjadi nilai tambah

Dokumen wajib:
- CV
- Transkrip nilai
- Motivation letter
Kirim ke legal.hr@pratamalaw.example.id.""",
        "expected": {
            "position": "Legal Intern",
            "company": "Firma Hukum Pratama & Rekan",
            "location": "Jakarta Selatan",
            "work_mode": "hybrid",
            "program_type": "mandiri",
            "duration_months": 3.0,
            "deadline": "2027-02-05",
            "min_semester": 6,
            "accepted_majors": ["hukum"],
            "min_gpa": 3.3,
            "required_skills": ["legal drafting", "riset hukum"],
            "preferred_skills": ["bahasa inggris"],
            "required_documents": ["cv", "transkrip", "motivation_letter"],
            "contact": "legal.hr@pratamalaw.example.id",
        },
    },
    {
        "name": "digital marketing e-commerce linktr.ee",
        "text": """Posisi: Digital Marketing Intern
Perusahaan: CV Semesta Niaga
Lokasi: Yogyakarta (WFH)
Durasi: 3 bulan
Tutup: 18 Januari 2027
Mahasiswa minimal semester 4 dari Manajemen, Bisnis Digital, atau Ilmu Komunikasi.
Keahlian:
- Digital marketing, Meta Ads, dan Google Analytics
- E-commerce (Shopee & Tokopedia)
Nilai plus: Canva dan Copywriting
Lampirkan CV dan portofolio ke linktr.ee/semestaniaga""",
        "expected": {
            "position": "Digital Marketing Intern",
            "company": "CV Semesta Niaga",
            "location": "Yogyakarta",
            "work_mode": "remote",
            "duration_months": 3.0,
            "deadline": "2027-01-18",
            "min_semester": 4,
            "accepted_majors": ["manajemen", "bisnis digital", "ilmu komunikasi"],
            "required_skills": ["digital marketing", "meta ads", "google analytics", "e-commerce"],
            "preferred_skills": ["canva", "copywriting"],
            "required_documents": ["cv", "portofolio"],
            "contact": "linktr.ee/semestaniaga",
        },
    },
    {
        "name": "farmasi quality control tanpa batas ipk",
        "text": """Posisi: Quality Control Intern
Perusahaan: PT Medika Sehat Sentosa
Lokasi: Cikarang (Onsite)
Program magang wajib kuliah (MBKM) selama 4 bulan.
Terbuka untuk mahasiswa semester 6 ke atas jurusan Farmasi atau Kimia.
Tanpa batas IPK.
Menguasai Six Sigma dan Excel.
Berkas: CV, surat pengantar kampus, dan KTM.
Pendaftaran paling lambat 30 Januari 2027 melalui recruitment@medikasehat.example.id.""",
        "expected": {
            "position": "Quality Control Intern",
            "company": "PT Medika Sehat Sentosa",
            "location": "Cikarang",
            "work_mode": "onsite",
            "program_type": "wajib_kuliah",
            "duration_months": 4.0,
            "min_semester": 6,
            "accepted_majors": ["farmasi", "kimia"],
            "required_skills": ["six sigma", "excel"],
            "required_documents": ["cv", "surat_pengantar", "ktm"],
            "deadline": "2027-01-30",
            "contact": "recruitment@medikasehat.example.id",
        },
        "missing": ["min_gpa"],
    },
    {
        "name": "psikologi people ops tanpa deadline",
        "text": """Posisi: People Operations Intern
Perusahaan: PT Harmoni Talenta
Penempatan: Surabaya (Hybrid)
Minimal semester 5 jurusan Psikologi atau Manajemen.
Keahlian: manajemen sdm, komunikasi, dan kerja tim.
Kirim CV dan surat rekomendasi ke https://docs.google.com/forms/d/e/1FAIpQLTest/viewform""",
        "expected": {
            "position": "People Operations Intern",
            "company": "PT Harmoni Talenta",
            "location": "Surabaya",
            "work_mode": "hybrid",
            "min_semester": 5,
            "accepted_majors": ["psikologi", "manajemen"],
            "required_skills": ["manajemen sdm", "komunikasi", "kerja tim"],
            "required_documents": ["cv", "surat_rekomendasi"],
            "contact": "https://docs.google.com/forms/d/e/1FAIpQLTest/viewform",
        },
        "missing": ["deadline", "min_gpa", "duration_months"],
    },
    {
        "name": "arsitektur dan pwk gis",
        "text": """LOWONGAN MAGANG: Urban Planning Intern
Perusahaan: PT Tata Ruang Nusantara
Lokasi: Semarang (Onsite)
Durasi: 6 bulan | Mulai: 1 Maret 2027 | Tutup: 14 Februari 2027
Mahasiswa minimal semester 6 prodi Perencanaan Wilayah dan Kota atau Arsitektur, IPK min. 3,00.
Menguasai AutoCAD, SketchUp, dan GIS (QGIS/ArcGIS).
Plus: Revit
Kirim CV dan portofolio ke karir@tataruang.example.id""",
        "expected": {
            "position": "Urban Planning Intern",
            "company": "PT Tata Ruang Nusantara",
            "location": "Semarang",
            "work_mode": "onsite",
            "duration_months": 6.0,
            "start_date": "2027-03-01",
            "deadline": "2027-02-14",
            "min_semester": 6,
            "accepted_majors": ["perencanaan wilayah dan kota", "arsitektur"],
            "min_gpa": 3.0,
            "required_skills": ["autocad", "sketchup", "gis"],
            "preferred_skills": ["revit"],
            "required_documents": ["cv", "portofolio"],
            "contact": "karir@tataruang.example.id",
        },
    },
    {
        "name": "lowongan minim informasi tanpa tebakan",
        "text": "Dibuka kesempatan magang bagi mahasiswa aktif yang ingin belajar dunia kerja.",
        "expected": {},
        "missing": [
            "position",
            "company",
            "location",
            "work_mode",
            "duration_months",
            "deadline",
            "min_semester",
            "min_gpa",
            "accepted_majors",
            "required_documents",
            "required_skills",
            "contact",
        ],
    },
]
