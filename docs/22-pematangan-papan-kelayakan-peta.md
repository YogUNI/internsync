# Blueprint & Pelacak Eksekusi — Pematangan Alur Inti `/papan`, `/kelayakan`, & `/peta`

> **Tujuan:** Mematangkan 3 halaman jantung alur lamaran mahasiswa (**Papan Lamaran → Cek Kelayakan → Peta Persiapan**) agar 100% mudah dipahami oleh mahasiswa non-IT, bebas bug logika/cache/hidrasi/kontras, seimbang secara layout di Desktop (`1440px`) & Mobile (`390px`), dan memiliki navigasi 5-arah yang utuh tanpa jalan buntu.
> **Sumber Audit:** Audit live Chrome (`1440×900` & `390×844`) + bedah menyeluruh kode DB, API, AI engine, dan seluruh komponen domain (`board-list`, `kanban-board`, `application-card`, `compare-dialog`, `criterion-row`, `route-timeline`, `task-item`, `reminders_sync`, `plan_service`, `generator`) pada 2026-12-31.
> **Status:** Blueprint final lengkap lintas 5 lapisan — siap eksekusi bertahap.

---

## 1. Batasan Mutlak (Wajib Dipatuhi di Semua Step)

1. **Aturan Emas (`AGENTS.md`):**
   - Kelayakan tetap 100% deterministik (Rule #1); tidak ada keputusan AI pada skor kelayakan.
   - Nol data profil dikirim ke AI eksternal (Rule #3).
   - Nol dependensi baru di `package.json` maupun `pyproject.toml` (Rule #6).
2. **Design System & UX Writing (`docs/06-ui-ux-desain.md`, `design/tokens.css`, `ux-writing-id`):**
   - Hanya memakai token resmi `design/tokens.css` (`pnpm --filter web check:tokens` wajib lulus).
   - Nol glassmorphism (`backdrop-blur`), nol gradien ungu, nol emoji sebagai ikon UI, nol em-dash (`—`) pada salinan antarmuka, dan nol jargon teknis (*"tanpa tebakan AI"*, *"Versi mesin e1"*, *"Dari templat"*, *"(.ics)"*, *"dibaca 100% lokal di browsermu"*).
   - Sapaan `"kamu"`, bahasa Indonesia sehari-hari yang hangat & langsung ke aksi, target sentuh `>= 44px`, fokus terlihat `--focus`, hormati `prefers-reduced-motion`, dan `overflowX === 0` di `1440px` maupun `390px`.
3. **Protokol Perubahan Spesifikasi (`docs/14`):**
   - Relaksasi aturan transisi status lamaran di `/papan` (Step 1) diperbarui serentak pada migrasi SQL, `apps/web/lib/applications/status.ts`, `apps/web/lib/assistant/action-executor.ts`, seluruh tes unit/DB, `docs/01-fitur.md`, `docs/13-diagram.md`, dan `CHANGELOG.md`.

---

## 2. Perbaikan Lintas Halaman (Fondasi Alur 5-Arah)

1. **Komponen `ApplicationStepper` Interaktif (`apps/web/components/domain/application-stepper.tsx`):**
   - Dipakai bersama di `/kelayakan/[id]` dan `/peta/[postingId]`:
     - `1 Lembar bedah` → tautan klik-langsung ke `/hasil/[extractionId]` (atau disabled sopan bila `extractionId` null).
     - `2 Cek kelayakan` → tautan klik-langsung ke `/kelayakan/[postingId]`.
     - `3 Peta persiapan` → tautan klik-langsung ke `/peta/[postingId]`.
   - Mobile (`390px`): dipadatkan menjadi **1 baris ringkas** (`<= 52px`) berisi tombol kembali + nama tahap aktif (*"2/3 · Cek kelayakan"* / *"3/3 · Peta persiapan"*) + tombol lompat tahap.
2. **Jalur Lompat Utuh 5-Arah:**
   - `/papan` (menambah `postings.extraction_id` pada kueri `apps/web/app/(app)/papan/page.tsx`): akses langsung ke `Kelayakan`, `Peta`, `Lembar bedah`, dan `Latihan wawancara`.
   - `/kelayakan/[id]`: akses langsung ke `Papan`, `Lembar bedah`, `Peta`, `Latihan wawancara`, dan `Eksplor Magang` (`/lowongan`).
   - `/peta/[postingId]` (menambah `extraction_id` pada kueri `postings` di `PetaClient`): akses langsung ke `Lembar bedah`, `Kelayakan`, `Papan`, dan `Latihan wawancara`.
3. **Konsistensi Sorotan Sidebar & Ruang Aman Floating Assistant FAB:**
   - Di `apps/web/app/(app)/_components/app-workspace-shell.tsx`: kelompokkan `/bedah` & `/hasil` di menu **Bedah Lowongan** (fase pra-konfirmasi), sementara `/papan`, `/kelayakan`, dan `/peta` konsisten di menu **Papan Lamaran** (fase evaluasi & eksekusi lamaran tersimpan) agar sorotan sidebar tidak meloncat saat pindah dari Langkah 2 ke Langkah 3.
   - Tambah padding bawah aman (`pb-28 lg:pb-24`) pada `/papan`, `/kelayakan`, dan `/peta` agar tombol mengambang `Asisten` tidak pernah menimpa tombol *"Perlu perbaikan"*, kartu, atau teks bantuan.
4. **Fix LCP Warning Next.js:**
   - Tambahkan `loading="eager"` / `priority` pada gambar maskot `cheerful.webp` di launcher agar warning LCP console bersih.

---

## 3. Rancangan Detail Step 1 — Pematangan Total `/papan` (Papan Lamaran)

### 3.1 Perbaikan Sistem & Database (Status Fleksibel + Harmonis dengan Pengingat & Chatbot)
- **Masalah saat ini:** Trigger `application_can_move()` di [20261221093000_application_status_guard.sql](file:///c:/Users/Axioo%20Pongo/internsync/supabase/migrations/20261221093000_application_status_guard.sql) dan [status.ts](file:///c:/Users/Axioo%20Pongo/internsync/apps/web/lib/applications/status.ts) mengunci status 1 langkah maju tanpa bisa mundur, dan menampilkan `"Tarik lamaran"` bahkan saat masih di `Tersimpan`.
- **Konsep Baru (`supabase/migrations/20261231160000_flexible_application_status.sql` + `status.ts`):**
  - 6 tahap aktif (`saved`, `preparing`, `ready`, `applied`, `interview`, `result`) boleh dipindah **maju ke tahap aktif mana pun** (mahasiswa yang sudah langsung melamar cukup 1 klik ke `Dilamar`, bukan 3×!) **dan boleh mundur ke tahap aktif sebelumnya** bila salah geser.
  - Tahap `withdrawn` ("Dibatalkan / Ditarik") tetap tersedia sebagai arsip non-destruktif, dan kini **boleh dipulihkan kembali ke `saved` ("Tersimpan")** bila tertekan tidak sengaja!
  - **Harmoni dengan `trg_applications_sync_reminders`:** Karena trigger pengingat (`20261221120000_reminders_sync.sql`) aktif pada `update of deadline, status`, memindahkan kartu mundur ke `ready`/`preparing`/`saved` otomatis menghidupkan kembali pengingat H-7/H-3/H-1, dan maju ke `applied`/`withdrawn` otomatis membersihkannya — 100% sinkron!
  - **Harmoni dengan Chatbot Asisten (`action-executor.ts`):** Pemindahan ke `withdrawn` tetap mensyaratkan Konfirmasi Level 3; aksi pindah tahap lain mengikuti `canMove()` terbaru dan seluruh tes (`status.test.ts`, `papan-client.test.tsx`, `action-executor`) diperbarui serentak.
  - **Label Kontekstual + Undo 1-Klik:**
    - Pada status `saved`/`preparing`/`ready` → label di menu `⋯` adalah **`"Arsipkan / batalkan"`** (pindah ke bagian *Diarsipkan*, bisa dipulihkan).
    - Pada status `applied`/`interview` → labelnya **`"Tarik lamaran"`**.
    - Setiap perpindahan status menampilkan **Toast dengan tombol `Urungkan`** selama 5 detik (memanggil update balik ke `from` secara mulus).

### 3.2 Layout & Desain Kartu Baru `/papan`
```text
Desktop (1440px):
+-----------------------------------------------------------------------------+
| Hero Ringkas Deep Navy:                                                     |
|  Kiri: "Papan lamaran" + subjudul adaptif + CTA [+ Bedah lowongan baru]     |
|        (mengarah ke /bedah, BUKAN /beranda!)                                |
|  Kanan: 3 Angka Jujur (Disiapkan · Dilamar · Wawancara/Hasil)               |
|         + bar progres rasio sudah dilamar (0% bila 0 dilamar, bukan 100%!)  |
+-----------------------------------------------------------------------------+
| Toolbar 1 Baris Rapi:                                                       |
|  [🔍 Cari posisi/perusahaan (id="papan-search" name="q")]                    |
|  [Tenggat terdekat] [Tenggat dekat] [Bandingkan] | [Papan | Daftar]         |
+-----------------------------------------------------------------------------+
| Mode Papan (Kanban Lapang — horizontal scroll mulus, kolom min-w-[276px]):  |
|  [< Geser kiri] [01 Tersimpan] [02 Persiapan] [03 Siap] [04 Dilamar] ... [>]|
|                                                                             |
|  Isi Kartu Baru (lebar ~276px — NOL teks terpotong, pembeda jelas!):        |
|  +-------------------------------------------+                              |
|  | [::] Judul Posisi Lengkap (max 2 baris) ⋯ |  <- menu ⋯: Lihat lembar     |
|  |      Nama Perusahaan · Mode Kerja/Lokasi  |     bedah, Latihan wawancara,|
|  | [Tenggat 1 baris] [Badge Kelayakan]       |     Ubah tahap, Arsip, Hapus |
|  | Progres tugas: 2/5 (40%) [====------]     |                              |
|  | [ Lanjut ke Siap → ]  [ Ubah tahap ]      |  <- 1-klik maju + pilih bebas|
|  | [  Kelayakan  ]   [  Peta persiapan →  ]  |  <- 2 tombol setara jelas    |
|  +-------------------------------------------+                              |
|                                                                             |
| Mode Daftar (Toggle 1-klik untuk mahasiswa non-IT):                         |
|  Kartu baris penuh dikelompokkan per tahap dengan filter semua 6 tahap!     |
+-----------------------------------------------------------------------------+
```

### 3.3 Poin Polish Teknis, Empty State & Mobile (`390px`) `/papan`
- **Tampilkan Pembeda Kartu Nyata (`eligibilityOverall` + `workMode`/`location`):** Data ini **sudah** diambil di `papan/page.tsx` untuk `CompareDialog`, kini ditampilkan langsung sebagai pill ringkas di setiap kartu (contoh: `Memenuhi` hijau / `Perlu dicek` kuning / `Belum memenuhi` merah + `Remote` / `Hybrid`) sehingga dua lowongan dengan judul mirip tidak lagi terlihat kembar!
- **Fix Error Hidrasi Merah (`@dnd-kit`):** Pasang `id="papan-lamaran-dnd"` pada `<DndContext>` dan hanya mount `KanbanBoard` di viewport `>= 768px` (tidak ikut render tersembunyi di mobile) → 0 hydration mismatch & 0 lencana merah Next.js!
- **Fix Kontras Tombol `Bandingkan` Aktif:** Pakai `border-action bg-action text-white hover:bg-action-hover hover:text-white` (teks & ikon 100% putih kontras tinggi).
- **Empty State 2 Jalur:** Ganti teks *"di beranda"* dan tombol tunggal ke `/beranda` menjadi 2 tombol jelas: **`Bedah lowongan baru`** (`/bedah`) dan **`Jelajahi Eksplor Magang`** (`/lowongan`).
- **Fix Mobile `390px`:**
  - Teks hero mobile tidak menyebut *"Seret kartu ke kolom berikutnya"* — ganti *"Ketuk tombol tahap pada kartu untuk memperbarui progres lamaranmu."*
  - Padatkan padding hero mobile agar kartu pertama langsung terlihat *above the fold*.
  - `BoardList` menampilkan **semua 6 tahap** (*Semua*, *Tersimpan*, *Persiapan*, *Siap*, *Dilamar*, *Wawancara*, *Hasil*) dengan `scrollbar-none` rapi tanpa memotong label kasar.
- **Fix Modal Bandingkan (`compare-dialog.tsx`):** Hapus subjudul `"tanpa tebakan AI"` dan rapikan duplikasi tenggat (`Tidak disebutkan` + `Tanpa tenggat` → satu baris bersih `"Tenggat belum disebutkan"`), plus pastikan tampilan mobile nyaman dibaca.

---

## 4. Rancangan Detail Step 2 — Pematangan Total `/kelayakan/[id]` (Cek Kelayakan)

### 4.1 Fix Bug Cache Stale, Matematika Pembilang & Tautan Aksi
1. **Fix Bug Cache Stale (`eligibility-client.tsx`):**
   - Saat ini `staleTime: Number.POSITIVE_INFINITY` membuat halaman tetap menampilkan hasil **lama** setelah mahasiswa pulang dari `/akun#edit-profil` usai melengkapi CV/skill/IPK!
   - Ubah menjadi `staleTime: 0` dengan `refetchOnMount: "always"` + `refetchOnWindowFocus: false` sehingga setiap kali mahasiswa kembali ke `/kelayakan/[id]`, skor otomatis segar dari profil terkininya!
   - Saat tombol `"Periksa ulang"` diklik manual, tampilkan toast ramah *"Hasil kelayakan diperbarui dari profil terkinimu."* + indikator singkat *"Baru saja diperiksa"*.
2. **Pisahkan Syarat Disebutkan vs Tidak Disebutkan (Pembilang 100% Akurat):**
   - Pisahkan kriteria:
     - `evaluatedCriteria`: kriteria yang benar-benar disebut lowongan (`status !== "not_applicable"` dan `reason_code !== "requirement_not_stated"`).
     - `unstatedCriteria`: kriteria dengan `reason_code === "requirement_not_stated"` (mis. `Dokumen` saat lowongan tidak menyebut syarat dokumen).
   - **Pembilang Hero & Progress Bar:** selalu `passCount / evaluatedCriteria.length` (mis. `2 / 3` = `67%`), **100% konsisten secara matematika** dan tidak pernah menghukum mahasiswa untuk bidang yang kosong di lowongan!
   - **Tampilan `unstatedCriteria`:** badge netral **`Tidak disyaratkan`** (`bg-cloud text-ink-muted`, ikon `MinusCircle`) dengan teks *"Lowongan ini tidak mencantumkan syarat ini, jadi tidak mengurangi penilaianmu."* — bukan peringatan kuning `"Belum bisa dicek"`!
3. **Fix Tautan Aksi & Empati Penghalang Mutlak (`view.ts` & `copy/eligibility.json`):**
   - Perbaiki pemetaan `actionHref`:
     - `complete_profile` → **`/akun#edit-profil`** (bukan `/mulai`!)
     - `wait_semester` → **`/lowongan`** dengan label aksi jelas *"Cari lowongan yang sesuai semestermu"* — **TIDAK PERNAH** melempar ke `/peta`!
     - `choose_other_posting` / `consider_other_posting` → **`/lowongan`** (bukan `"/"` landing page!)
     - Aksi dokumen (`make_cv`, `make_portfolio`, dll.) → `/peta/${postingId}`.
   - Sinkronkan `copy/eligibility.json` lewat `pnpm sync:copy` bila label diperbarui.
   - **Copy Adaptif Kartu `Langkah berikutnya`:**
     - Jika gagal karena penghalang profil statis (`min_semester`, `accepted_majors`, `min_gpa`): beri pesan jujur & suportif + CTA utama **`Cari lowongan yang cocok`** (`/lowongan`) dan CTA sekunder **`Tetap buka peta persiapan`** (`/peta/${postingId}`).
     - Jika lulus atau hanya kurang dokumen/persiapan: CTA utama tetap **`Lanjut ke peta persiapan`** (`/peta/${postingId}`).

### 4.2 Pembersihan Jargon & Mobile `390px` `/kelayakan/[id]`
- Ganti `"Diperiksa aturan pasti · tanpa tebakan AI"` → **`"Hasil pencocokan profil dengan syarat lowongan"`**.
- Di *"Bagaimana ini dihitung?"*:
  - Hapus `"Versi mesin e1"` dan ganti bobot angka mentah (`0,50`/`0,20`) menjadi badge **`Skill utama`** vs **`Skill pendukung`**.
  - Pada mobile `< sm`, ubah tabel 4 kolom menjadi **daftar kartu mini bertumpuk** (nama skill, badge *Utama/Pendukung*, kecocokan `%`, status) → **0 scrollbar horizontal**!
- Ringkas bar atas mobile menjadi 1 baris (`<= 52px`) + tampilkan **tombol aksi cepat utama** langsung di bawah `EligibilityBanner` pada mobile (`lg:hidden`) agar mahasiswa HP tidak harus scroll `3.500px` dulu!

---

## 5. Rancangan Detail Step 3 — Pematangan Total `/peta/[postingId]` (Peta Persiapan)

### 5.1 Fix 3 Bug Sistem Backend & Data
1. **Fix Bug Kritis Urutan Tugas Kronologis (`packages/ai/src/internsync_ai/plan/generator.py` & `apps/api/app/plan_service.py`):**
   - Di `generator.py`: simpan urutan kronologis berbasis **`-lead_time_days`** (semakin besar `lead_time_days`, semakin awal dikerjakan) saat `due_date is None`, sehingga urutannya **selalu logis**:
     1. *Cek ulang syarat lowongan*
     2. *Perbarui profil dan keterampilan*
     3. *Rapikan CV*
     4. *Tulis surat lamaran atau motivation letter*
     5. ***Kirim lamaran*** (selalu paling akhir!)
   - Di `plan_service.py._payload()`: urutkan tugas tanpa tanggal berdasarkan **`int(row.get("sort_order") or 0)`** (BUKAN `title` alfabetis!).
2. **Fix Bug `Jalur magang` Tidak Tersimpan ke DB (`apps/api/app/plan_service.py`):**
   - Saat mahasiswa mengubah `Jalur magang` (`job_type`) lewat `POST /v1/postings/{id}/plan`, `PlanService.build()` kini **turut memperbarui `postings.job_type`** di Supabase (bila `job_type` eksplisit dikirim dan valid) sehingga saat halaman di-refresh, pilihan jalur magang mahasiswa tidak mental kembali ke `"Belum ditentukan"`!
3. **Fix Double `POST /plan` (`ERR_ABORTED`) + Muat `extraction_id`, `status`, & Status Pengingat Email:**
   - Di `PetaClient`: ubah `staleTime: 30_000` dan `refetchOnWindowFocus: false` pada `useQuery(["plan", ...])`.
   - Muat `postings.extraction_id` (untuk link *Lembar bedah* di Stepper), `applications.status` (untuk aksi 1-klik *"Tandai Siap Melamar"* / *"Tandai Sudah Dilamar"* langsung dari `/peta`!), dan status consent `reminders` (untuk menampilkan lencana jujur *"Pengingat email H-7, H-3, H-1 aktif"* atau *"Pengingat email belum aktif · Aktifkan di Akun"*).

### 5.2 Layout Baru `/peta/[postingId]` (Seimbang, Inline-Actionable & Bebas Form Fatigue)
```text
Desktop (1440px):
+-----------------------------------------------------------------------------+
| ← Papan lamaran   [✓ 1 Lembar bedah → ✓ 2 Cek kelayakan → 3 Peta persiapan] |
+-----------------------------------------------------------------------------+
| Hero Deep Navy:                                                             |
|  Judul, Perusahaan, Pill Status Lamaran Saat Ini + Tenggat/Countdown        |
|  Kanan: Progres (X dari Y selesai) + Maskot + tombol 1-klik saat 100%:      |
|         [Tandai Siap Melamar] / [Tandai Sudah Dilamar]                      |
+-----------------------------------------------------------------------------+
| Jalur Tenggat (Adaptif!):                                                   |
|  • Jika BELUM ada tenggat → Banner ringkas 1 baris:                         |
|    "Belum ada tenggat lamaran. Atur tanggalnya agar jadwal tugas otomatis   |
|     terhitung mundur."  [ input date ] [ Simpan tenggat ]                   |
|  • Jika SUDAH ada tenggat → Timeline tonggak + [Simpan ke Kalender]         |
|    + status ringkas pengingat email H-7/H-3/H-1                             |
+-----------------------------------------------------------------------------+
| Kolom Kiri (flex-1 — seimbang penuh!)   | Kolom Kanan (340px — ringkas!)    |
| 1. Daftar tugas persiapan               | 1. Tambah tugas sendiri           |
|    - Filter 1 baris: Semua · Belum ·    |    ("Contoh: Minta tanda tangan   |
|      Selesai                            |     dosen" — tidak terpotong!)    |
|    - Baris tugas bersih: checkbox 44px, | 2. Pengaturan peta                |
|      tanpa badge "Dari templat", chip   |    - Tenggat lamaran              |
|      tanggal klik-edit inline, ubah     |    - Jalur magang (+ konfirmasi!) |
|      judul & hapus aman (Undo/Confirm)  | 3. Lanjut eksekusi                |
| 2. Panduan magang kampus (PDF / teks)   |    - Status & aksi 1-klik papan   |
| 3. Catatan pribadi lamaran              |    - Latihan wawancara            |
+-----------------------------------------------------------------------------+
```

### 5.3 Poin Polish Detail Kecil `/peta/[postingId]`
- **Hapus Jargon:**
  - `Tambahkan ke Kalender (.ics)` → **`Simpan ke Kalender`**.
  - `TaskItem` (`task-item.tsx`): jadikan prop `source` opsional (`source?: string | null`); jangan tampilkan badge `"Dari templat"` pada tugas bawaan, tampilkan hanya bila `gap` (*"Dari cek kelayakan"*), `guide` (*"Dari panduan kampus"*), atau `user` (*"Tugas pribadimu"*).
  - `"dibaca 100% lokal di browsermu"` → `"diproses langsung di perangkatmu tanpa diunggah ke server"`.
  - Placeholder → `"Contoh: Minta tanda tangan dosen"`.
- **Pengaman Aksi Tidak Sengaja:**
  - **Hapus tugas:** munculkan **dialog konfirmasi singkat** (atau Toast Undo) sebelum tugas hilang permanen.
  - **Ganti `Jalur magang`:** munculkan **dialog konfirmasi singkat** (*"Ganti ke jalur [X]? Tugas bawaan yang belum selesai akan disesuaikan. Tugas yang sudah selesai dan tugas buatanmu tetap aman."*) sebelum memicu `regenerate: true`.
- **Filter Mobile `390px`:** Label ringkas `"Semua"`, `"Belum"`, `"Selesai"` agar selalu pas 1 baris tanpa patah.

---

## 6. Peta Eksekusi Bertahap (4 Step)

- [x] **Step 1 — Fondasi Lintas Halaman & Pematangan `/papan`:**
  - Migrasi `20261231160000_flexible_application_status.sql` + `status.ts` + sinkron `action-executor.ts` + update `docs/01` & `docs/13` + `ApplicationStepper` klik-langsung + sidebar active alignment + `loading="eager"` LCP fix + layout Kanban lapang (`min-w-[276px]`) & Mode Daftar + kartu pembeda (`eligibilityOverall` & `workMode`) + menu `⋯` (*Lembar bedah*, *Latihan*, *Arsip/Tarik*, *Hapus*) + fix `@dnd-kit` hydration + fix kontras `Bandingkan` + fix CTA `/bedah` + Empty State 2 jalur + fix hero/filter mobile + Toast Undo + tes unit.
- [x] **Step 2 — Pematangan `/kelayakan/[id]`:**
  - Fix stale cache (`staleTime: 0`, `refetchOnMount: "always"`), pisahkan `evaluatedCriteria` vs `unstatedCriteria` (pembilang akurat + badge `"Tidak disyaratkan"`), fix `actionHref` (`wait_semester`/`choose_other_posting`/`consider_other_posting` → `/lowongan`, `complete_profile` → `/akun#edit-profil`), copy adaptif untuk penghalang mutlak, hapus jargon (*Versi mesin e1*, bobot mentah → *Skill utama / pendukung*), mobile stacked view untuk tabel keterampilan, ringkas bar atas mobile + CTA cepat di bawah banner, update `copy/eligibility.json` + `pnpm sync:copy` + tes unit.
- [x] **Step 3 — Pematangan `/peta/[postingId]`:**
  - Fix urutan kronologis tugas (`generator.py` + `plan_service.py` + `pytest`), fix persistensi `postings.job_type` saat ubah jalur magang, deduplikasi fetch `POST /plan`, muat `extraction_id` + `applications.status` + status consent `reminders`, banner inline *"Atur tenggat"* saat tenggat kosong + status pengingat email, aksi 1-klik naik tahap (*Tandai Siap Melamar* / *Tandai Sudah Dilamar*) langsung dari `/peta`, seimbangkan layout 2 kolom desktop (pindah *Panduan kampus* & *Catatan pribadi* ke kolom kiri), bersihkan `TaskItem` & chip tanggal inline, konfirmasi ganti jalur magang & konfirmasi hapus tugas, bersihkan jargon & placeholder, tes unit.
- [x] **Step 4 — Verifikasi Global & Audit Live Chrome (`1440×900` + `390×844`):**
  - Jalankan `packages/ai` (`ruff`, `mypy`, `pytest`), `apps/api` (`ruff`, `mypy`, `pytest`), `apps/web` (`check:tokens`, `lint`, `typecheck`, `vitest`, `build`).
  - Uji live di Chrome pada `/papan`, `/kelayakan/5b70ad77-2854-4cd9-bab2-eaf54562e7b1`, dan `/peta/5b70ad77-2854-4cd9-bab2-eaf54562e7b1` (Desktop `1440px` + Mobile `390px`): pastikan **0 console/hydration error**, **0 LCP warning**, **0 teks terpotong**, **0 kontras rusak**, urutan tugas kronologis benar, dan **0 `overflowX`**.

---

## 7. Log Eksekusi

| Step | Status | Tanggal | Ringkasan Bukti & Verifikasi |
| :--- | :--- | :--- | :--- |
| Blueprint Final Audit & Rancangan | Selesai | 2026-12-31 | Audit live Chrome 3 halaman + bedah mendalam seluruh komponen domain, trigger `reminders_sync`, `plan_service`, `generator`, & cache TanStack Query; menyusun `docs/22-pematangan-papan-kelayakan-peta.md` |
| Step 1 — Fondasi & `/papan` | Selesai | 2026-12-31 | Migrasi `20261231160000_flexible_application_status.sql`, `status.ts` + `action-executor.ts`, `ApplicationStepper`, sidebar alignment, Kanban `280px` + Mode Daftar, kartu bersih menu `⋯` (`Lembar bedah` + `Latihan`), fix `@dnd-kit` hydration & kontras `Bandingkan`, Toast `Urungkan`, update `docs/01` & `docs/13`; `check:tokens`, `eslint`, `tsc`, & 67/67 suite vitest lulus |
| Step 2 — `/kelayakan/[id]` | Selesai | 2026-12-31 | Fix cache stale (`staleTime: 0`, `refetchOnMount: "always"`), pisahkan `evaluatedCriteria` vs `unstatedCriteria` (pembilang akurat + badge `"Tidak disyaratkan"`), fix `actionHref` (`wait_semester`/`choose_other_posting`/`consider_other_posting` → `/lowongan`, `complete_profile` → `/akun#edit-profil`), copy adaptif penghalang mutlak, hapus jargon (`Versi mesin e1`, bobot mentah → `Skill utama/pendukung`), mobile stacked cards + CTA cepat + `ApplicationStepper`, `sync:copy`, verifikasi `packages/ai` & `apps/web` lulus |
| Step 3 — `/peta/[postingId]` | Selesai | 2026-12-31 | Fix urutan kronologis tugas (`generator.py` + `plan_service.py` berbasis `-lead_time_days`), persistensi `postings.job_type`, deduplikasi `POST /plan` (`staleTime: 30_000`), muat `extraction_id`/`status`/`reminders` consent, banner inline *"Atur tenggat"* + status pengingat email, aksi 1-klik naik tahap (*Siap/Dilamar*), layout 2 kolom seimbang (pindah *Panduan* & *Catatan* ke kiri), hilangkan `"Dari templat"` & `(.ics)`, chip tanggal klik-edit inline, konfirmasi hapus tugas & ganti jalur magang; seluruh tes `packages/ai`, `apps/api`, & `apps/web` lulus |
| Step 4 — Verifikasi & Live QA | Selesai | 2026-12-31 | Audit live Chrome Desktop `1440×900` & Mobile `390×844` pada `/papan`, `/kelayakan`, & `/peta` (0 console/hydration/LCP error, 0 overflowX, urutan tugas kronologis benar `#5 Kirim lamaran`, 10/10 `/papan`, 8/8 `/kelayakan` usai polish 1-baris mobile top bar, 10/10 `/peta` usai polish `pr-8` dialog); `packages/ai` 458 passed, `apps/api` 203 passed, `apps/web` `check:tokens`/`eslint`/`tsc`/67 suite vitest/`next build` hijau |
