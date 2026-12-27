# 16 — Audit Putaran 2 & Peta Pematangan Engine + Produk (Pra-Deploy & PKM-KI)

**Tanggal audit:** 27 Desember 2026  
**Posisi repo yang diaudit:** cabang `main` pada commit `0114686` (pasca-merge PR #87 — Paket 2B IndoBERT NER Pipeline)  
**Relasi dokumen:** Kelanjutan langsung dari [15-audit-celah-dan-perbaikan.md](15-audit-celah-dan-perbaikan.md) (Batch 1–8 + Polish Penutup, PR #74–#83 sudah selesai seluruhnya).

Dokumen ini mencatat **temuan jujur putaran 2** terhadap engine AI, taksonomi, keandalan backend, alur inti mahasiswa, dan Ruang Latihan — beserta **rencana pematangan 5 tahap berturut-turut** sebelum masuk ke deploy publik (Fase 9). Setiap temuan sudah diverifikasi langsung pada kode dan laporan evaluasi nyata (`eval/reports/0.2.0-*.md`), dan semua perbaikan wajib menjaga **7 Aturan Emas** di `AGENTS.md`.

---

## 1. Ringkasan Eksekutif — Mengapa Belum Layak Deploy Sekarang

Walau seluruh fitur Fase 0–8.4, CV parser lokal (PR #84), perbaikan presisi live (PR #85), serta paket riset 2A & 2B (PR #86–#87) sudah terpasang dan seluruh CI hijau, audit langsung pada kode & laporan benchmark menemukan **15 celah nyata** yang dikelompokkan dalam **3 klaster besar**:

| # | Klaster Temuan | Jumlah | Keparahan Tertinggi | Dampak Langsung jika Tidak Diperbaiki |
|---|---|---:|---|---|
| **1** | **Bug Kritis Alur Konfirmasi URL/Poster & Lembar Bedah** | 3 (`MAT-01`–`MAT-03`) | **P0 (Bloker)** | Mahasiswa yang menyalakan izin *"Simpan teks lowongan"* **gagal total (`HTTP 422`)** saat mengonfirmasi lowongan dari Tautan Publik atau Poster. |
| **2** | **Kematangan Engine AI, Taksonomi & Keandalan LLM/NER** | 5 (`MAT-04`–`MAT-08`) | **P0 (Kualitas Inti)** | Taksonomi backend cuma kenal **5 jurusan & 20 skill** (bikin mayoritas mahasiswa non-IT/Komunikasi salah dicap `belum_layak` & CV parser lokal melewatkan 70%+ skill); belum ada multi-key failover LLM (masih 3/20 fallback di `0.2.0`); `NER_MODEL_PATH` belum disambung di FastAPI; Tier 1 fallback & beberapa bidang non-inti masih lemah. |
| **3** | **Kematangan Produk, Alur Peta/Papan & Ruang Latihan** | 7 (`MAT-09`–`MAT-15`) | **P1 (UX & Daya Saing PKM-KI)** | Panduan kampus belum bisa drop PDF lokal; lamaran salah tempel di Papan belum bisa dihapus; tidak ada tombol pintas *"Latihan untuk lowongan ini"*; riwayat sesi latihan belum bisa dibuka detailnya; bank pertanyaan monoton; Ruang Latihan baru 2D dasar tanpa reaksi adaptif/3D; state memori single-worker belum siap skala. |

---

## 2. Daftar Rinci Temuan Jujur (Terverifikasi di Kode & Eval)

### Klaster 1 — Bug Kritis Alur Konfirmasi URL/Poster & Lembar Bedah

#### `MAT-01` (P0) — Konfirmasi ekstraksi URL & Poster gagal `HTTP 422` saat izin *"Simpan teks lowongan"* aktif
- **Lokasi:**
  - `apps/web/app/_components/s0-workbench.tsx:69-82`
  - `apps/web/app/hasil/[id]/hasil-client.tsx:63-70`
  - `apps/web/app/hasil/tamu/page.tsx` (payload konfirmasi tamu)
  - `apps/api/app/confirm_service.py:137-138, 178, 195-210`
- **Masalah nyata:**
  Saat pengguna mengirim **Tautan publik** (`mode === "url"`) atau **Unggah poster** (`mode === "image"`), `S0Workbench` menyimpan string `"https://..."` atau `"Poster: nama-file.png"` sebagai `sourceText` di `sessionStorage`. Ketika pengguna menyalakan izin `store_posting_text` di `/akun` lalu menekan **Konfirmasi hasil**, frontend mengirim string tersebut sebagai `source_text`. Di backend, `ConfirmService._source_text()` menghitung `compute_text_hash(provided)` dan membandingkannya dengan `extractions.text_hash` (yang dihitung dari teks halaman HTML hasil `fetch_url` atau SHA-256 bytes gambar poster). Hash pasti tidak cocok → API mengembalikan **`422 validation_error: "source_text tidak cocok dengan teks yang diekstrak."`** dan lamaran **tidak bisa dikonfirmasi**.
- **Solusi target:**
  1. Pisahkan dengan tegas metadata tampilan sesi (`sourceMode: "text" | "url" | "image"`, `sourceLabel`, `posterPreviewDataUrl` opsional) dari `rawText` yang sah dikirim sebagai `source_text`.
  2. Hanya kirim `source_text` pada `POST /confirm` bila `sourceMode === "text"` (atau bila API untuk `source_type="url"` mengembalikan teks terbersihkan yang hash-nya identik dengan `text_hash`). Untuk `source_type="image"`, `source_text` selalu `null` karena sumbernya gambar, bukan teks mentah.
  3. Di `ConfirmService._source_text()`, bila `source_type == "image"`, abaikan atau tolak dengan pesan jelas tanpa menghalangi konfirmasi; tambahkan tes unit + integrasi API & tes web untuk seluruh 3 mode (`text`, `url`, `image`) saat consent `store_posting_text` = `true` dan `false`.

#### `MAT-02` (P1) — Panel kanan Lembar Bedah tidak menampilkan pratinjau poster lokal maupun teks asli hasil fetch URL
- **Lokasi:** `apps/web/app/_components/s0-workbench.tsx:69-82`; `apps/web/app/hasil/_components/hasil-view.tsx:54-82`; `apps/web/lib/extraction/session-store.ts`; `apps/api/app/routers/extractions.py`
- **Masalah nyata:**
  Setelah ekstraksi dari **Poster** atau **Tautan publik**, panel kanan Lembar Bedah (`/hasil/[id]` & `/hasil/tamu`) hanya menampilkan 1 baris `"Poster: file.png"` atau URL mentah sehingga fitur unggulan **sorotan kutipan bukti (`EvidenceText`)** dan verifikasi visual terhadap poster asli tidak terasa.
- **Solusi target:**
  1. Untuk `source_type="image"`: simpan pratinjau poster sementara di memori tab / `sessionStorage` (jika ukuran masuk batas aman, atau object URL sementara; langsung dibersihkan sesudah konfirmasi) lalu tampilkan pratinjau gambar poster (dengan zoom/toggle) di panel kanan Lembar Bedah agar mahasiswa bisa mengecek hasil ekstraksi berdampingan dengan posternya (0 byte disimpan ke server/disk — patuh Aturan Emas & privasi).
  2. Untuk `source_type="url"`: kembalikan `extracted_text` opsional dalam respons sesi ekstraksi (tidak disimpan ke DB tanpa consent!) agar `sessionStorage` tab aktif dapat menampilkan teks asli halaman lengkap dengan sorotan kutipan `EvidenceText` dan hash-nya cocok 100% bila user mengaktifkan `store_posting_text`.

#### `MAT-03` (P2) — Halaman `/hasil/[id]` yang sudah `confirmed` tidak punya tombol pintas ke `/kelayakan/[posting_id]`
- **Lokasi:** `apps/web/app/hasil/[id]/hasil-client.tsx:147-163`; `apps/api/app/routers/extractions.py` (`GET /v1/extractions/{id}`)
- **Masalah nyata:**
  Jika mahasiswa kembali ke `/hasil/[id]` untuk ekstraksi yang sudah pernah dikonfirmasi, tombol konfirmasi nonaktif tanpa mengarahkan mahasiswa ke `posting_id` terkait di halaman `/kelayakan/[posting_id]`.
- **Solusi target:**
  Sertakan `posting_id` opsional pada respons `GET /v1/extractions/{id}` bila sudah dikonfirmasi, dan tampilkan CTA langsung **"Lanjut cek kelayakan →"** di `HasilView`.

---

### Klaster 2 — Kematangan Engine AI, Taksonomi & Keandalan LLM/NER

#### `MAT-04` (P0) — Taksonomi `schema/skills_taxonomy.yaml` terlalu kecil (hanya 5 jurusan & 20 keterampilan)
- **Lokasi:**
  - `schema/skills_taxonomy.yaml:1-29`
  - `apps/web/lib/data/skills.json` (dibangkitkan dari `skills_taxonomy.yaml`)
  - `apps/web/lib/profile/cv-parser.ts:35-68` (sudah punya 32 jurusan, tidak sinkron dengan backend)
  - `packages/ai/src/internsync_ai/eligibility/hard.py:104-111`
  - `packages/ai/src/internsync_ai/eligibility/engine.py:65-108`
- **Masalah nyata:**
  1. Backend hanya mengenal **5 jurusan** (`ilmu komunikasi`, `teknik informatika`, `manajemen`, `akuntansi`, `desain komunikasi visual`). Mahasiswa jurusan lain (**Hukum, Psikologi, Teknik Industri, Teknik Elektro, Teknik Sipil, Teknik Mesin, Arsitektur, Statistika, Sains Data, Matematika, Ekonomi Pembangunan, Bisnis Digital, Administrasi Bisnis/Publik, Hubungan Internasional, Ilmu Politik, Sosiologi, Sastra Inggris, Farmasi, Kesehatan Masyarakat, Ilmu Gizi, Pariwisata, Agribisnis, Pendidikan, Perpajakan**) tidak punya alias/rumpun di backend. Contoh gagal nyata: profil `"Ilmu Hukum"` vs lowongan `"Hukum"` atau `"Teknik Industri"` vs `"Industrial Engineering"` → langsung `fail` (`major_mismatch`)!
  2. Backend & `skills.json` hanya mengenal **20 keterampilan**. Keterampilan magang yang sangat umum di Indonesia belum ada sama sekali: React, Next.js, TypeScript, Node.js, Java, Go, C/C++, PHP, Laravel, Flutter, Kotlin, Swift, HTML/CSS, Tailwind CSS, Git, Docker, REST API, Machine Learning, Deep Learning, R, Tableau, Power BI, Looker Studio, Google Analytics, Meta Ads, Google Ads, TikTok Ads, SEM, Email Marketing, Brand Strategy, Adobe Illustrator, Premiere Pro, After Effects, CapCut, Video Editing, Fotografi, Videografi, UI/UX Design, Wireframing, User Research, Blender, AutoCAD, SolidWorks, SAP, Accurate, Brevet Pajak, Financial Modeling, Audit, Legal Research, Contract Drafting, Recruitment/HRIS, Administrasi Perkantoran, Customer Service, Business Development, Sales/Negosiasi, Supply Chain, Notion, Trello, Jira, Google Workspace, Bahasa Mandarin, Bahasa Jepang, dll.
  3. Akibatnya: **CV parser lokal** (yang membaca `skills.json`) melewatkan mayoritas skill di CV mahasiswa, **Tier 1 Rules** hanya mencapai `required_skills F1 = 0,274` & `accepted_majors F1 = 0,296`, dan **Mesin Kelayakan** sering memberi `skill_score = 0%` karena gagal mencocokkan alias standar industri.
- **Solusi target:**
  1. Perluas `schema/skills_taxonomy.yaml` secara terkurasi menjadi **≥ 35 jurusan** (dengan rumpun `group` yang rapi: `teknologi`, `ekonomi`, `sosial`, `komunikasi`, `desain`, `hukum`, `psikologi`, `teknik`, `sains`, `kesehatan`, `bahasa`, `pertanian`, `pariwisata`, `pendidikan`) dan **≥ 90 keterampilan** lintas seluruh kategori, bebas alias ganda (divalidasi otomatis oleh `load_taxonomy()`).
  2. Regenerasi `apps/web/lib/data/skills.json` (plus sertakan daftar saran jurusan agar `cv-parser.ts`, `/mulai`, dan backend memakai **satu sumber kebenaran tunggal**).
  3. Verifikasi `eval/skill_eval.py` (100 pasangan `skill_pairs.jsonl`) tidak mengalami false positive pada 30 *hard negatives* (`Hard-Neg FP = 0/30`).

#### `MAT-05` (P1) — Belum ada Multi-Key LLM Failover / Rotation di backend
- **Lokasi:** `apps/api/app/config.py:22-28`; `apps/api/app/providers.py:11-20`; `packages/ai/src/internsync_ai/llm/openai_compatible.py`
- **Masalah nyata:**
  Pada benchmark live `0.2.0` (`eval/reports/0.2.0-cascade-gemini-3.5-flash-lite.md:19`), terjadi **3/20 galat/fallback LLM** (rate-limit/timeout sementara) yang langsung menurunkan F1 `deadline` (`1.00 → 0.914`) dan `accepted_majors` (`0.918 → 0.864`). Saat ini `Settings` hanya menerima satu `LLM_API_KEY` — meskipun pengguna sudah menyediakan 2 kunci Gemini API untuk cadangan limit.
- **Solusi target:**
  1. Tambah dukungan env opsional `LLM_API_KEYS` (daftar kunci dipisah koma, mundur mulus ke `LLM_API_KEY` tunggal bila `LLM_API_KEYS` kosong — 100% kompatibel mundur).
  2. Di `OpenAICompatibleClient` (atau wrapper `FallbackLLMClient` di `packages/ai/src/internsync_ai/llm/`): saat kunci aktif menerima `HTTP 429` atau `5xx`/timeout, otomatis rotasi ke kunci berikutnya sebelum menyerah ke `LLMUnavailable`. Pastikan tidak ada kunci API yang pernah masuk ke log (`scrub_pii`).
  3. Uji dengan `httpx.MockTransport`: kunci 1 mengembalikan `429` → otomatis sukses di kunci 2 tanpa galat ke pengguna.

#### `MAT-06` (P1) — `NER_MODEL_PATH` belum disambung di `apps/api` (`main.py` & `ExtractionService`)
- **Lokasi:** `apps/api/app/config.py:30-31`; `apps/api/app/main.py:47-56`; `apps/api/app/extraction_service.py:113-127, 194`
- **Masalah nyata:**
  Adapter Tier 2 NER (`load_ner_model()` di `packages/ai/src/internsync_ai/tier2_ner/onnx_runner.py`) sudah selesai di Paket 2B dan terhubung ke `eval/harness.py`, tetapi `apps/api` belum pernah memuat `settings.ner_model_path` di `_lifespan()` maupun meneruskannya sebagai `ner=self._ner` ke `pipeline.run()`.
- **Solusi target:**
  1. Di `apps/api/app/providers.py`, tambah `build_ner_model(settings)` yang mengembalikan `None` saat `settings.ner_model_path` kosong, atau memuat `load_ner_model(settings.ner_model_path)` dengan fail-safe log terstruktur bila berkas/runtime ONNX tidak tersedia.
  2. Teruskan `ner` ke `ExtractionService` dan `pipeline.run(text, client=client, budget_ok=gate.allowed, ner=self._ner)`.
  3. Tambah tes unit di `apps/api/tests/` memverifikasi bahwa saat `ner` terpasang, `ExtractionService` memanggil Tier 2 dan mencatat `ner:<id>` di `pipeline_version`.

#### `MAT-07` (P1) — Presisi Tier 1 Rules & 4 bidang lemah Cascade perlu ditingkatkan secara terukur
- **Lokasi:**
  - `packages/ai/src/internsync_ai/tier1_rules/rules.py`
  - `packages/ai/src/internsync_ai/normalize/` (`dates.py`, `documents.py`, `majors.py`, `skills.py`)
  - `prompts/extract_lowongan.md`
  - Laporan baseline acuan: `eval/reports/0.2.0-rules-smoke.md` & `eval/reports/0.2.0-cascade-gemini-3.5-flash-lite.md`
- **Masalah nyata (angka terukur dari `0.2.0`):**
  1. **Mode Tier 1 saja (`0.2.0-rules-smoke.md`)** — `core_f1 = 0.6483`, `overall_f1 = 0.5045`:
     - `position` F1 = **`0.0000`** (hanya mendeteksi label eksplisit `Posisi: ...`, belum menangkap judul baris pertama / pola `We are hiring: ...` / `Lowongan Magang ...` / `... Intern`).
     - `location` F1 = **`0.0952`** (hanya label `Lokasi:`, belum menangkap pola `Penempatan di Jakarta Selatan` / nama kota Indonesia berbatas jelas dalam konteks penempatan).
     - `accepted_majors` F1 = **`0.2963`** (bergantung pada 5 jurusan lama & `_MAJOR_HINT` hanya menangkap 1 baris pertama, bukan blok bullet/daftar jurusan).
     - `required_skills` F1 = **`0.2740`** & `preferred_skills` F1 = **`0.0714`** (bergantung pada 20 skill lama & hanya memindai baris yang memuat kata kunci hint, bukan blok bullet di bawah heading `Kualifikasi:`/`Requirements:`/`Persyaratan:`).
     - `deadline` F1 = **`0.3478`** (belum menangkap pola umum seperti `paling lambat ...`, `maksimal tanggal ...`, `sebelum ...`, `periode pendaftaran: ... - <tanggal>`, `submit by ...`).
     - `contact` F1 = **`0.5714`** (hanya regex email/HP, belum menangkap URL pendaftaran resmi seperti `bit.ly/...`, `forms.gle/...`, `s.id/...`, `linktr.ee/...`, `docs.google.com/forms/...`, `karir.*` — padahal `contact` **tidak dikirim ke LLM** karena aturan PII!).
  2. **Mode Cascade `rules,llm` (`0.2.0-cascade-gemini-3.5-flash-lite.md`)** — `core_f1 = 0.9431`, `overall_f1 = 0.8385`:
     - `preferred_skills` F1 = **`0.4651`** (sering tertukar dengan `required_skills` atau terlewat karena prompt kurang tegas memisahkan *"diutamakan / nilai tambah / plus / nice to have / familiar with"*).
     - `contact` F1 = **`0.5714`** (100% tanggung jawab Tier 1 karena dikecualikan dari LLM).
     - `field_area` F1 = **`0.6471`** & `location` F1 = **`0.6667`** (variasi penulisan singkat vs lengkap; perlu penegasan format ringkas di `prompts/extract_lowongan.md`).
- **Solusi target:**
  1. Perkuat Tier 1 untuk: blok bullet `Kualifikasi/Requirements/Keahlian`, `contact` URL form pendaftaran, pola `deadline` (`paling lambat`, `maksimal`, rentang pendaftaran, `submit by`), pola `position` & `location` berpresisi tinggi (tetap **0% false fill** — jangan menebak bila tidak ada bukti!).
  2. Tajamkan instruksi `preferred_skills`, `field_area`, dan `location` di `prompts/extract_lowongan.md`.
  3. Jalankan benchmark live penuh `eval/harness.py` (`rules` & `rules,llm`) dan arsipkan laporan `0.3.0` + tabel perbandingan `0.2.0` vs `0.3.0`. **Target minimum:**
     - `rules` saja: `core_f1 ≥ 0.78`, `overall_f1 ≥ 0.65`, `halluc = 0.00%`, `false_fill = 0.00%`.
     - `rules,llm`: `core_f1 ≥ 0.95`, `overall_f1 ≥ 0.88`, `preferred_skills ≥ 0.68`, `contact ≥ 0.80`, `galat = 0/20`, `halluc = 0.00%`.

#### `MAT-08` (P2 — Tugas Tim Lapangan) — Ekspansi Golden Set ke 100–150 Lowongan Nyata & Pelatihan IndoBERT Nyata
- **Lokasi:** `eval/golden/golden.jsonl` (saat ini seed v0 = 20 lowongan), `docs/annotation-guide.md`, `eval/inter_annotator.py`, `eval/eligibility_eval.py`, `ml/train_ner_colab.ipynb`
- **Masalah nyata:**
  Secara kode seluruh infrastruktur riset & pelatihan (Paket 2A & 2B) sudah siap, namun data golden set masih seed v0 (`n = 20`) dan belum ada bobot model ONNX IndoBERT terlatih dari data publik 500–1.000+ lowongan.
- **Solusi target:**
  Dikerjakan paralel oleh tim manusia (tidak boleh digenerate LLM untuk Golden Set — Aturan Emas #5 & `docs/09` §3), lalu kunci ulang `GOLDEN.sha256` dengan ADR dan jalankan ulang seluruh harness + notebook Colab T4.

---

### Klaster 3 — Kematangan Pengalaman Produk, Peta/Papan & Ruang Latihan

#### `MAT-09` (P1) — Unggah PDF Panduan Magang Kampus (100% Lokal di Browser) di Peta Persiapan
- **Lokasi:** `apps/web/app/(app)/peta/[postingId]/peta-client.tsx:47-55`; `apps/web/lib/profile/extract-pdf.ts`
- **Masalah nyata:**
  Mahasiswa sering menerima buku panduan magang / SOP KP kampus dalam bentuk **PDF** (5–30 halaman). Saat ini dialog *"Tempel panduan"* di `/peta/[postingId]` hanya menerima copy-paste teks manual.
- **Solusi target:**
  Pakai ulang `extractPdfText()` (`pdfjs-dist`, sudah ada dari ADR 0014, **0 dependensi baru**) di dialog panduan kampus: mahasiswa bisa **memilih/menjatuhkan file PDF** → teks diekstrak 100% lokal di browser → masuk ke kotak tinjau (maks 30.000 karakter, dengan catatan privasi jelas) → klik *"Baca langkah"* → pilih langkah yang mau dijadikan tugas `source='guide'`.

#### `MAT-10` (P1) — Hapus Lamaran dari Papan (`/papan`)
- **Lokasi:** `apps/web/app/(app)/papan/papan-client.tsx`; `apps/web/components/domain/application-card.tsx`
- **Masalah nyata:**
  Mahasiswa belum bisa menghapus lamaran yang salah tempel atau duplikat di Papan Lamaran (hanya bisa memindah status atau menarik ke *"Ditarik"*).
- **Solusi target:**
  Tambahkan aksi **"Hapus lamaran"** (melalui menu kartu + dialog konfirmasi dua langkah yang jelas bahwa tugas & pengingat terkait ikut dihapus), menggunakan RLS `applications_own` (`DELETE` pada `applications` cascade ke `tasks` dan `reminders`). Tambahkan tes komponen + unit + verifikasi E2E.

#### `MAT-11` (P1) — Jembatan 1-Klik dari Kelayakan & Peta ke Ruang Latihan (`?posting=<id>`)
- **Lokasi:**
  - `apps/web/app/(app)/kelayakan/[id]/_components/eligibility-ledger.tsx`
  - `apps/web/app/(app)/peta/[postingId]/_components/peta-view.tsx`
  - `apps/web/app/(app)/latihan/page.tsx:14-58`
  - `apps/web/app/(app)/latihan/_components/practice-room-client.tsx:131-145`
- **Masalah nyata:**
  Alur produk seharusnya mengalir mulus dari **Bedah Lowongan → Cek Kelayakan → Peta Persiapan → Latihan Wawancara**. Saat ini `/latihan` berdiri terpisah dan tidak membaca query parameter `?posting=<id>`, serta tidak ada tombol pintas dari `/kelayakan/[id]` maupun `/peta/[postingId]`.
- **Solusi target:**
  1. Baca `searchParams.posting` di `apps/web/app/(app)/latihan/page.tsx` dan teruskan `initialPostingId` ke `PracticeRoomClient` (otomatis memilih skenario `wawancara` dan lowongan tersebut bila cocok dengan daftar `postings` milik pengguna).
  2. Tambahkan tombol sekunder **"Latihan wawancara untuk posisi ini"** di `/peta/[postingId]` (dan di `/kelayakan/[id]` saat status `layak` / `perlu_verifikasi`).

#### `MAT-12` (P1) — Riwayat Sesi Latihan di S6 Belum Bisa Dibuka Detail Rangkumannya
- **Lokasi:** `apps/web/app/(app)/latihan/page.tsx:41-51`; `apps/web/app/(app)/latihan/_components/practice-room-client.tsx`
- **Masalah nyata:**
  Data `summary` (tempo, filler, jeda, durasi, rubrik STAR/sidang/presentasi, saran utama) sebenarnya sudah ikut di-query dari `practice_sessions`, tetapi di S6 hanya dirender sebagai kartu ringkas 1–2 baris dan **tidak bisa diklik** untuk melihat evaluasi lengkapnya lagi.
- **Solusi target:**
  Tambahkan klik/tombol **"Lihat rangkuman"** pada setiap kartu riwayat di S6 yang membuka `PracticeSummaryView` dalam tampilan detail (dengan tombol *"Kembali ke daftar"* & *"Latihan lagi dengan setelan ini"*).

#### `MAT-13` (P2) — Bank Pertanyaan Ruang Latihan Terlalu Monoton (Hanya 3 Template Statis)
- **Lokasi:** `packages/ai/src/internsync_ai/practice/personas.py:22-127`
- **Masalah nyata:**
  `DEFAULT_QUESTION_BANKS` hanya memiliki tepat 3 kalimat tetap per skenario (`wawancara`, `sidang`, `presentasi`), sehingga jika mahasiswa berlatih lebih dari sekali, pertanyaan terasa identik dan kurang mencerminkan bidang lowongan (IT/Data vs Desain/Kreatif vs PR/Marketing vs Keuangan/Bisnis/HR).
- **Solusi target:**
  Perluas bank pertanyaan di `personas.py` menjadi beberapa variasi berkualitas berbahasa Indonesia per skenario + variasi khusus lintas rumpun bidang (`teknologi/data`, `desain/kreatif`, `komunikasi/marketing`, `bisnis/keuangan/hr`, `umum`), dengan pemilihan deterministik/terkendali (tetap 0 profil dikirim ke LLM — hanya konteks lowongan).

#### `MAT-14` (P2) — Ruang Latihan Tahap 2 (Karakter 3D VRM) & Tahap 3 (Reaksi Adaptif)
- **Lokasi:** `docs/10-rencana-eksekusi.md:450-462`; `docs/07-ruang-latihan.md` §8; `apps/web/app/(app)/latihan/_components/`
- **Masalah nyata:**
  Ruang Latihan saat ini baru Tahap 1 (karakter 2D SVG dasar). Untuk nilai jual demo & daya tarik PKM-KI:
  - **Tahap 3 (`reactions.ts` — bisa dibangun ringan bahkan di 2D terlebih dulu!):** fungsi murni `(metrics, state) -> Reaction` yang memberi isyarat visual & teks non-menghakimi (mis. tempo > 180 kpm → *"Pelan-pelan, tarik napas sebentar"*; jeda panjang → *"Ambil waktumu, lanjutkan poin intinya"*), dilengkapi saklar **"Reaksi karakter"** (hidup/mati).
  - **Tahap 2 (3D VRM):** karakter 3D VRM (`@react-three/fiber`, `three`, `@pixiv/three-vrm` via ADR + verifikasi lisensi aset `.vrm` ≤ 15 MB), di-`dynamic import` khusus rute `/latihan`, animasi prosedural (kedip, napas, anggukan, miring kepala, lip-sync), monitor FPS otomatis fallback ke `AvatarStage2D` bila WebGL gagal atau FPS < 20 selama 3 detik.

#### `MAT-15` (P2) — Kesiapan Multi-Worker & Operasional Pra-Deploy (Fase 9)
- **Lokasi:** `docs/11-pertanyaan-terbuka.md` (`C10`, `C12`, `C20`, `C24`); `docs/10-rencana-eksekusi.md:465-473`; `apps/api/app/{guest_ticket.py, idempotency.py, practice_service.py}`
- **Masalah nyata:**
  - `GuestTickets._hits`, `IdempotencyStore`, dan `PracticeService._runtime` (sesi tanpa consent transkrip) masih memakai memori proses tunggal.
  - Belum ada Lighthouse CI (`.github/workflows/lighthouse.yml`), konfigurasi deploy produksi (`fly.toml` / `render.yaml` / checklist Vercel + Supabase Redirect URL), maupun email kontak privasi resmi (`C20`).
- **Solusi target:**
  Dikerjakan di **Tahap 5 (Fase 9)** setelah Batch A–D beres, agar yang di-deploy ke publik benar-benar versi yang sudah matang dan bebas bug kritis.

---

## 3. Peta Eksekusi 5 Tahap Pematangan (Urutan Kerja Bertahap)

Aturan kerja tetap ketat: **1 tahap = 1 cabang (`feat/...` atau `fix/...`) = 1 PR kecil ke `main`**, selalu tampilkan rencana singkat sebelum coding, tes ditulis dulu untuk logika inti, dan klaim selesai hanya dengan bukti perintah + output nyata.

### Tahap 1 — Batch A: Fondasi Engine & Bug Kritis
- **Cabang target:** `fix/mat-a-taxonomy-url-failover-ner`
- **Cakupan temuan:** `MAT-01`, `MAT-02`, `MAT-03`, `MAT-04`, `MAT-05`, `MAT-06`
- **Rincian pekerjaan:**
  1. Perluas `schema/skills_taxonomy.yaml` (≥ 35 jurusan + ≥ 90 keterampilan lintas bidang kampus Indonesia) → regen `apps/web/lib/data/skills.json` + sinkronkan `cv-parser.ts` agar memakai taksonomi yang sama.
  2. Perbaiki bug `422` konfirmasi URL/Poster saat consent `store_posting_text` ON (`s0-workbench.tsx`, `session-store.ts`, `hasil-client.tsx`, `hasil/tamu/page.tsx`, `confirm_service.py`), tampilkan pratinjau poster lokal / teks asli URL di panel kanan `HasilView`, dan tambah tombol **"Lanjut cek kelayakan →"** pada ekstraksi `confirmed`.
  3. Tambah **Multi-Key LLM Failover** (`LLM_API_KEYS` di `apps/api/app/config.py`, `providers.py`, dan `packages/ai/src/internsync_ai/llm/`) dengan rotasi otomatis saat `429`/timeout tanpa membocorkan kunci di log.
  4. Sambungkan `NER_MODEL_PATH` ke `apps/api/app/providers.py`, `main.py`, dan `extraction_service.py` → diteruskan ke `pipeline.run(..., ner=...)`.
- **Kriteria selesai (wajib terukur):**
  - `packages/ai`: `pytest`, `ruff`, `mypy --strict` hijau; tes failover 429 → key 2 lulus; tes taksonomi 35+ jurusan & 90+ skill tanpa alias duplikat.
  - `eval`: `skill_eval.py --check` & `alias-only` tetap **Hard-Neg FP = 0/30**; `make eval-smoke` hijau tanpa regresi.
  - `apps/api`: `pytest`, `ruff`, `mypy` hijau; tes konfirmasi `text`/`url`/`image` dengan consent ON & OFF semuanya `200`; tes wiring `ner` lulus.
  - `apps/web`: `lint`, `check:tokens`, `typecheck`, `test`, `build` hijau; uji E2E konfirmasi URL & Poster saat consent ON sukses masuk ke `/kelayakan/[id]`.

### Tahap 2 — Batch B: Peningkatan Presisi Tier 1 Rules & Cascade + Benchmark Live Ulang
- **Cabang target:** `feat/mat-b-engine-precision-eval`
- **Cakupan temuan:** `MAT-07`
- **Rincian pekerjaan:**
  1. Tingkatkan Tier 1 Rules (`packages/ai/src/internsync_ai/tier1_rules/rules.py` & normalizer): blok bullet kualifikasi/skill/jurusan, pola `deadline` Indonesia/Inggris lebih lengkap, `contact` menangkap URL formulir pendaftaran (`bit.ly`, `forms.gle`, `s.id`, `docs.google.com/forms`, `linktr.ee`, dll.), pola `position` & `location` berpresisi tinggi dengan bukti kutipan sah.
  2. Perbaiki panduan pemisahan `preferred_skills`, `field_area`, dan `location` di `prompts/extract_lowongan.md`.
  3. Jalankan benchmark live penuh menggunakan `eval/harness.py` (dengan 2 Gemini API keys failover aktif!) dan arsipkan `eval/reports/0.3.0-rules-smoke.{json,md}`, `eval/reports/0.3.0-cascade-gemini-3.5-flash-lite.{json,md}`, serta tabel perbandingan `0.2.0` vs `0.3.0`.
  4. Perbarui `eval/reports/smoke-baseline.json` jika Tier 1 naik signifikan (sesuai gerbang regresi CI).
- **Kriteria selesai (wajib terukur):**
  - `rules` saja: `core_f1 ≥ 0.78`, `overall_f1 ≥ 0.65`, `halluc = 0.00%`, `false_fill = 0.00%`.
  - `rules,llm`: `core_f1 ≥ 0.95`, `overall_f1 ≥ 0.88`, `preferred_skills ≥ 0.68`, `contact ≥ 0.80`, `galat = 0/20`, `halluc = 0.00%`.

### Tahap 3 — Batch C: Pematangan UX Produk (PDF Panduan Lokal, Hapus Lamaran, Alur Terhubung & Riwayat Latihan)
- **Cabang target:** `feat/mat-c-ux-pdf-guide-board-practice`
- **Cakupan temuan:** `MAT-09`, `MAT-10`, `MAT-11`, `MAT-12`, `MAT-13`
- **Rincian pekerjaan:**
  1. **PDF Panduan Kampus Lokal** di `/peta/[postingId]` memakai `extractPdfText()` (`pdfjs-dist`, 0 dependensi baru, 100% di browser) di samping tab tempel teks.
  2. **Hapus Lamaran** di `/papan` lengkap dengan dialog konfirmasi aman & update optimistis + rollback.
  3. **Jembatan 1-Klik ke Ruang Latihan** (`?posting=<id>`) dari `/kelayakan/[id]` & `/peta/[postingId]` ke `/latihan`.
  4. **Detail Riwayat Sesi Latihan** di S6 agar setiap sesi lama bisa dibuka rangkuman S8 lengkapnya.
  5. **Bank Pertanyaan Multi-Bidang** di `packages/ai/src/internsync_ai/practice/personas.py` (IT/Data, Desain/Kreatif, PR/Marketing, Bisnis/Keuangan/HR, Umum) + tes unit.
- **Kriteria selesai (wajib terukur):**
  - Seluruh tes unit/komponen/API/AI hijau, `check:tokens: OK`, axe WCAG 2A/AA = **0 pelanggaran**, mobile `360px` `overflowX = 0`, target sentuh ≥ 44 px.

### Tahap 4 — Batch D: Upgrade Ruang Latihan (Reaksi Adaptif + Karakter 3D VRM Opsional)
- **Cabang target:** Dipisah menjadi 2 PR kecil agar bersih dan tidak bengkak:
  - **D1 (`feat/8.11-reaksi-adaptif`):** `reactions.ts` (`docs/07` §8) + tes unit semua aturan + integrasi visual & isyarat non-menghakimi di `AvatarStage2D` + saklar **"Reaksi karakter"** (on/off).
  - **D2 (`feat/8.6-karakter-3d-vrm`):** ADR dependensi (`@react-three/fiber`, `three`, `@pixiv/three-vrm`) + ADR lisensi aset `apps/web/public/avatars/penguji.vrm` (≤ 15 MB) + `AvatarStage3D` (`dynamic import` khusus `/latihan`) + animasi prosedural + lip-sync + fallback otomatis ke 2D bila WebGL gagal atau FPS < 20 selama 3 detik.
- **Kriteria selesai (wajib terukur):**
  - Bundle halaman non-latihan (`/`, `/beranda`, `/papan`) tidak ketambahan Three.js; tes fallback WebGL/FPS < 20 lulus; axe 0 pelanggaran; 0 audio direkam.

### Tahap 5 — Fase 9: Pengerasan Produksi & Deploy Publik
- **Cabang target:** `feat/9-hardening-deploy-publik`
- **Cakupan temuan:** `MAT-15` + seluruh checklist `docs/10-rencana-eksekusi.md` Fase 9
- **Rincian pekerjaan:**
  1. Audit aksesibilitas menyeluruh (axe semua halaman, keyboard penuh, zoom 200%).
  2. Lighthouse CI (`.github/workflows/lighthouse.yml`, target LCP ≤ 2,5 dtk, a11y ≥ 95).
  3. Opsi Redis untuk state multi-worker (`C10`/`C24`) & observabilitas biaya `llm_usage` + peringatan 80% budget.
  4. Konfigurasi deploy produksi (`apps/api/fly.toml` / `render.yaml`, checklist Vercel `apps/web`, update Supabase Cloud Auth Site URL & Redirect URLs, rahasia GitHub Actions `API_PUBLIC_URL`/`CRON_SHARED_SECRET`, `docs/deploy-produksi.md`).
  5. Pembaruan `README.md`, `AGENTS.md`, dan panduan pengguna singkat untuk uji lapangan 30–50 mahasiswa & demo juri PKM-KI.

---

## 4. Pekerjaan Lapangan Paralel Tim (Non-Kode — Wajib untuk Nilai PKM-KI)

Kode yang matang harus didampingi **bukti lapangan nyata** (`docs/09` & `docs/12`):
- [ ] **Golden Set 100–150 lowongan publik nyata** (`docs/annotation-guide.md` + `eval/templates/annotation_template.csv` → `eval/inter_annotator.py`, target Cohen's κ ≥ 0,70, 0 pra-label LLM, kunci ulang `GOLDEN.sha256` + ADR).
- [ ] **Validasi Mesin Kelayakan oleh 2 pakar** (`eval/templates/eligibility_expert_template.jsonl` → `eval/eligibility_eval.py`, 50–100 pasangan profil×lowongan).
- [ ] **Benchmark 30–50 Poster Magang Nyata** (`eval/poster_eval.py`).
- [ ] **Opsional Pelatihan IndoBERT NER di Colab T4** (`ml/train_ner_colab.ipynb` pada 500–1.000+ lowongan latih bebas irisan organisasi dari Golden Set → ekspor ONNX → ablasi `rules,ner,llm` vs `rules,llm`).
- [ ] **Uji Pengguna 30–50 Mahasiswa + Kelompok Pembanding Chatbot Umum** (`docs/11` A1: ukur waktu, kesalahan, skor SUS) + **Survei Kebutuhan ≥ 100 mahasiswa** → arsipkan di `evidence/`.

---

## 5. Tabel Pelacakan Progres (Checklist Hidup)

| Tahap | Cabang / PR | ID Temuan | Status | Bukti Verifikasi Nyata |
|---|---|---|---|---|
| **Tahap 1 — Batch A** | `fix/mat-a-taxonomy-url-failover-ner` | `MAT-01` s.d. `MAT-06` | `[ ] Belum mulai` | — |
| **Tahap 2 — Batch B** | `feat/mat-b-engine-precision-eval` | `MAT-07` | `[ ] Belum mulai` | — |
| **Tahap 3 — Batch C** | `feat/mat-c-ux-pdf-guide-board-practice` | `MAT-09` s.d. `MAT-13` | `[ ] Belum mulai` | — |
| **Tahap 4 — Batch D1** | `feat/8.11-reaksi-adaptif` | `MAT-14` (Tahap 3) | `[ ] Belum mulai` | — |
| **Tahap 4 — Batch D2** | `feat/8.6-karakter-3d-vrm` | `MAT-14` (Tahap 2) | `[ ] Belum mulai` | — |
| **Tahap 5 — Fase 9** | `feat/9-hardening-deploy-publik` | `MAT-15` + Fase 9 | `[ ] Belum mulai` | — |
| **Lapangan PKM-KI** | Non-kode (`evidence/` + ADR) | `MAT-08` + Fase 10 | `[ ] Berjalan paralel` | — |
