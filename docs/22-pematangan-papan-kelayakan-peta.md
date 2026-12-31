# Blueprint & Pelacak Eksekusi — Pematangan Alur Inti `/papan`, `/kelayakan`, & `/peta`

> **Tujuan:** Mematangkan 3 halaman jantung alur lamaran mahasiswa (**Papan Lamaran → Cek Kelayakan → Peta Persiapan**) agar 100% mudah dipahami oleh mahasiswa non-IT, bebas bug logika/hidrasi/kontras, seimbang secara layout di Desktop (`1440px`) & Mobile (`390px`), dan memiliki navigasi 5-arah yang utuh tanpa jalan buntu.
> **Sumber Audit:** Audit live Chrome (`1440×900` & `390×844`) + bedah kode aktual pada 2026-12-31.
> **Status:** Blueprint siap review sebelum eksekusi Step 1.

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
   - Relaksasi aturan transisi status lamaran di `/papan` (Step 1) diperbarui serentak pada migrasi SQL, `apps/web/lib/applications/status.ts`, tes unit/DB, `docs/01-fitur.md`, `docs/13-diagram.md`, dan `CHANGELOG.md`.

---

## 2. Perbaikan Lintas Halaman (Fondasi Alur 5-Arah)

1. **Stepper 3-Tahap Benar-Benar Bisa Diklik (`ApplicationStepper` bersama untuk `/hasil`, `/kelayakan`, `/peta`):**
   - Desktop:
     - `1 Lembar bedah` → tautan aktif ke `/hasil/[extractionId]` (disabled halus dengan tooltip bila `extractionId` tidak tersedia).
     - `2 Cek kelayakan` → tautan aktif ke `/kelayakan/[postingId]`.
     - `3 Peta persiapan` → tautan aktif ke `/peta/[postingId]`.
   - Mobile (`390px`): 1 baris ringkas terpadu yang menampilkan nama tahap aktif + tombol balik/lanjut singkat (tidak makan 3 baris tinggi seperti sekarang!).
2. **Jalur Lompat Utuh 5-Arah:**
   - Dari `/papan` (lewat query `postings.extraction_id` di `papan/page.tsx`): akses langsung ke `Kelayakan`, `Peta`, `Lembar bedah`, dan `Latihan wawancara`.
   - Dari `/kelayakan/[id]`: akses langsung ke `Papan`, `Lembar bedah`, `Peta`, `Latihan wawancara`, dan `Eksplor Magang` (`/lowongan`).
   - Dari `/peta/[postingId]`: akses langsung ke `Lembar bedah` (query `postings.extraction_id` di `PetaClient`), `Kelayakan`, `Papan`, dan `Latihan wawancara`.
3. **Konsistensi Sidebar & Ruang Aman Floating Assistant FAB:**
   - Halaman `/kelayakan/[id]` dan `/peta/[postingId]` sama-sama ditandai konsisten di alur `Papan Lamaran` (atau alur persiapan pasca-bedah) sehingga sorotan sidebar tidak meloncat membingungkan saat pindah dari Langkah 2 ke Langkah 3.
   - Tambah ruang bawah aman (`pb-28 lg:pb-24`) di halaman `/papan`, `/kelayakan`, dan `/peta` agar tombol mengambang `Asisten` di pojok kanan bawah **tidak pernah menimpa** tombol *"Perlu perbaikan"*, kartu, atau teks bantuan.
4. **Fix LCP Warning Global:**
   - Tambahkan `loading="eager"` / `priority` pada gambar maskot `cheerful.webp` di launcher/hero agar warning LCP Next.js bersih.

---

## 3. Rancangan Detail Step 1 — Pematangan Total `/papan` (Papan Lamaran)

### 3.1 Perbaikan Sistem & Database (Aturan Status Manusiawi)
- **Masalah saat ini:** Trigger Postgres `application_can_move()` di [20261221093000_application_status_guard.sql](file:///c:/Users/Axioo%20Pongo/internsync/supabase/migrations/20261221093000_application_status_guard.sql) dan [status.ts](file:///c:/Users/Axioo%20Pongo/internsync/apps/web/lib/applications/status.ts) memaksa status hanya boleh maju 1 langkah tanpa bisa mundur, serta menawarkan `"Tarik lamaran"` bahkan saat masih di `Tersimpan`.
- **Konsep Baru (Migrasi `20261231160000_flexible_application_status.sql` + `status.ts`):**
  - 6 tahap aktif (`saved`, `preparing`, `ready`, `applied`, `interview`, `result`) boleh dipindahkan **maju ke tahap aktif mana pun** (mahasiswa yang sudah terlanjur melamar bisa langsung pilih `Dilamar` tanpa klik 3×!) **dan boleh mundur ke tahap aktif sebelumnya** bila salah geser.
  - Tahap `withdrawn` ("Dibatalkan / Ditarik") tetap tersedia sebagai arsip non-destruktif, dan kini **boleh dipulihkan kembali ke `saved` ("Tersimpan")** bila tertekan tidak sengaja!
  - Di UI: label `"Tarik lamaran"` hanya muncul jika status sudah `applied` atau `interview`; pada status `saved`/`preparing`/`ready` dilabeli lebih logis **`"Arsipkan / batalkan"`** di dalam menu `⋯` (dengan penjelasan bahwa kartu pindah ke bagian *Diarsipkan* di bawah, bukan terhapus).
  - Setiap perpindahan status memunculkan **Toast dengan tombol `Urungkan`** selama 5 detik!

### 3.2 Layout & Desain UI Baru `/papan`
```text
Desktop (1440px):
+-----------------------------------------------------------------------------+
| Hero Ringkas Deep Navy (lebih padat, tidak boros ruang):                    |
|  Kiri: "Papan lamaran" + subjudul adaptif + CTA [+ Bedah lowongan baru]     |
|        (mengarah ke /bedah, BUKAN /beranda!)                                |
|  Kanan: 3 Angka Jujur (Disiapkan · Dilamar · Wawancara/Hasil) + bar progres |
|         berbasis rasio kartu yang sudah dilamar (0% bila 0 dilamar!)        |
+-----------------------------------------------------------------------------+
| Toolbar 1 Baris Rapi:                                                       |
|  [🔍 Cari posisi/perusahaan (id+name)]                                      |
|  [Tenggat terdekat] [Tenggat dekat] [Bandingkan] | [Papan | Daftar]         |
+-----------------------------------------------------------------------------+
| Mode Papan (Kanban Lapang — horizontal scroll mulus, kolom min-w-[276px]):  |
|  [01 Tersimpan] [02 Persiapan] [03 Siap] [04 Dilamar] [05 Wawancara] [06]   |
|  (ditambah tombol geser cepat < > bila ada kolom tersembunyi di kanan)      |
|                                                                             |
|  Isi Kartu Baru (lebar ~276px — NOL teks kepotong!):                        |
|  +-------------------------------------------+                              |
|  | [::] Judul Posisi Lengkap (max 2 baris) ⋯ |  <- menu ⋯: Lembar bedah,   |
|  |      Nama Perusahaan · Mode Kerja         |     Latihan, Arsip, Hapus    |
|  | [Tenggat 1 baris] [Badge Kelayakan]       |                              |
|  | Progres tugas: 2/5 (40%) [====------]     |                              |
|  | [ Lanjut ke Siap → ]  [ Ubah tahap ▾ ]    |  <- 1-klik maju + pilih bebas|
|  | [  Kelayakan  ]   [  Peta persiapan →  ]  |  <- 2 tombol setara jelas    |
|  +-------------------------------------------+                              |
|                                                                             |
| Mode Daftar (Alternatif 1-klik untuk mahasiswa non-IT):                    |
|  Tabel/kartu baris penuh dikelompokkan per tahap — super lega & cepat scan! |
+-----------------------------------------------------------------------------+
```

### 3.3 Perbaikan Spesifik Mobile (`390px`) & Teknis `/papan`
- **Fix Error Hidrasi Merah (`@dnd-kit`):** Berikan `id="papan-lamaran-dnd"` pada `<DndContext>` dan hanya mount `KanbanBoard` pada viewport desktop (`useMediaQuery("(min-width: 768px)")` atau conditional render aman pasca-mount) agar 0 hydration warning di console!
- **Fix Input Aksesibilitas:** Tambah `id="papan-search"` dan `name="q"` pada kotak pencarian.
- **Fix Kontras Tombol `Bandingkan` Aktif:** Pastikan kelas aktif memakai `border-action bg-action text-white hover:bg-action-hover hover:text-white` (teks & ikon 100% putih kontras tinggi).
- **Fix Teks Hero Mobile:** Pada `< md`, tampilkan deskripsi *"Ketuk tombol tahap pada kartu untuk memperbarui progres lamaranmu."* (tidak menyebut *"Seret kartu ke kolom berikutnya"*!).
- **Fix Filter Tahap Mobile:** Tampilkan **seluruh 6 tahap** (*Semua*, *Tersimpan*, *Persiapan*, *Siap*, *Dilamar*, *Wawancara*, *Hasil*) dengan `scrollbar-none` rapi + padding kanan agar pill tidak terpotong kasar, dan padatkan hero mobile agar kartu pertama langsung terlihat tanpa scroll jauh.
- **Fix Modal Bandingkan:** Hapus duplikasi baris tenggat (`Tidak disebutkan` + `Tanpa tenggat` → cukup satu keterangan bersih `"Tenggat belum disebutkan"`) dan ganti subjudul `"tanpa tebakan AI"` → `"Ringkasan syarat, tenggat, dan kesiapan tiap lowongan secara berdampingan."`.

---

## 4. Rancangan Detail Step 2 — Pematangan Total `/kelayakan/[id]` (Cek Kelayakan)

### 4.1 Perbaikan Logika Skor, Pembilang & Tautan Aksi
1. **Pisahkan Syarat yang Disebutkan vs Tidak Disebutkan:**
   - Dalam `EligibilityLedger`, klasifikasikan kriteria menjadi:
     - **`evaluatedCriteria`:** kriteria yang benar-benar disebut di lowongan (`status !== "not_applicable"` dan `reason_code !== "requirement_not_stated"`).
     - **`unstatedCriteria`:** kriteria dengan `reason_code === "requirement_not_stated"` (mis. `Dokumen` saat lowongan tidak menyebut daftar dokumen).
   - **Pembilang Hero & Progress Bar:** selalu memakai **`passCount / evaluatedCriteria.length`** (mis. `2 / 3` = `67%`), sehingga **100% sinkron secara matematika** dan tidak pernah menghukum mahasiswa untuk bidang yang memang tidak dicantumkan lowongan!
   - **Tampilan `unstatedCriteria`:** diberi badge netral **`Tidak disyaratkan`** (`bg-cloud text-ink-muted`, ikon `MinusCircle`) dengan penjelasan ramah *"Lowongan ini tidak mencantumkan syarat ini, jadi tidak mengurangi penilaianmu."* — bukan peringatan kuning *"Belum bisa dicek"*!
2. **Perbaikan Tautan Tindak Lanjut (`actionHref` di `apps/web/lib/eligibility/view.ts` & `copy/eligibility.json`):**
   - `complete_profile` → `/akun#edit-profil` (*"Lengkapi profil di halaman Akun"*)
   - `wait_semester` → `/lowongan` (*"Cari lowongan untuk semestermu di Eksplor Magang"*) — **TIDAK PERNAH** lagi melempar ke `/peta`!
   - `choose_other_posting` / `consider_other_posting` → `/lowongan` (*"Cari lowongan lain yang lebih cocok"*) — **TIDAK PERNAH** melempar ke `"/"`!
   - Aksi dokumen (`make_cv`, `make_portfolio`, `request_transcript`, dll.) → tetap ke `/peta/${postingId}` (dengan label jelas *"Siapkan di peta persiapan"*).
3. **Empati `Langkah berikutnya` untuk Penghalang Mutlak:**
   - Deteksi apakah kegagalan berasal dari **penghalang profil statis** (`min_semester`, `accepted_majors`, `min_gpa`) vs **kekurangan yang bisa disiapkan** (`document:*`).
   - Jika gagal karena semester/jurusan/IPK:
     - Teks jujur & empatik: *"Syarat utama seperti semester/jurusan belum cocok untuk periode ini. Kamu bisa mencari lowongan lain yang langsung pas dengan profilmu, atau tetap menyimpan posisi ini sebagai referensi."*
     - CTA Utama: **`Cari lowongan yang cocok`** → `/lowongan`
     - CTA Sekunder: **`Tetap buka peta persiapan`** → `/peta/${postingId}`
   - Jika lulus atau hanya kurang dokumen/persiapan: CTA Utama tetap **`Lanjut ke peta persiapan`** → `/peta/${postingId}`.

### 4.2 Perbaikan Copy, Layout & Mobile `/kelayakan/[id]`
- **Bar Atas 1 Baris Ringkas:** Desktop menampilkan `← Papan lamaran` + Stepper 3-tahap klik-langsung + tombol `"Periksa ulang"` (munculkan toast `"Hasil kelayakan baru saja diperbarui dari profil terkinimu"` saat diklik). Mobile memadatkan navigasi + indikator tahap ke 1 baris rapi (`<= 52px`).
- **CTA Cepat di Mobile (`< lg`):** Tampilkan tombol aksi utama (`Lanjut ke peta persiapan` / `Cari lowongan cocok`) langsung di bawah `EligibilityBanner` agar mahasiswa HP tidak perlu scroll `3.500px` dulu!
- **Humanisasi `"Bagaimana ini dihitung?"`:**
  - Hapus `"Diperiksa aturan pasti · tanpa tebakan AI"` → ganti `"Pencocokan profil dengan syarat lowongan"`.
  - Hapus `"Versi mesin e1"` dan ganti angka bobot mentah (`0,50` / `0,20`) menjadi badge **`Utama`** vs **`Pendukung`**.
  - Pada mobile `< sm`, tampilkan daftar keterampilan sebagai **kartu mini bertumpuk** (nama skill, badge *Utama/Pendukung*, kecocokan `%`, dan keterangan *Cocok persis / Belum ada*) sehingga **0 scrollbar horizontal**!

---

## 5. Rancangan Detail Step 3 — Pematangan Total `/peta/[postingId]` (Peta Persiapan)

### 5.1 Fix Bug Kritis Urutan Tugas & Duplikasi Request
1. **Urutan Tugas Kronologis (`packages/ai/src/internsync_ai/plan/generator.py` & `apps/api/app/plan_service.py`):**
   - Tambahkan penentuan urutan kronologis berbasis `lead_time_days` menurun (`-(lead_time_days or 0)`) saat `due_date is None` di `generator.py`:
     - Tugas dengan `lead_time_days` terbesar (mis. *Cek ulang syarat*, *Perbarui profil*, *Rapikan CV*, *Tulis surat lamaran*) selalu berada di atas, dan **`Kirim lamaran` (`lead_time_days` terkecil = 1 hari)** selalu berada di **urutan paling akhir**!
   - Di `plan_service.py._payload()`: hormati `row.get("sort_order")` sebagai kunci utama untuk tugas tanpa tanggal (bukan `row.get("title")` alfabetis!).
   - Pastikan seluruh tes `packages/ai/tests/test_plan.py` & `apps/api/tests/test_plan_api.py` diuji untuk kasus **dengan tenggat** maupun **tanpa tenggat**.
2. **Hentikan Double `POST /plan` (`ERR_ABORTED`) & Muat `extraction_id`:**
   - Di `PetaClient`: ubah `staleTime: 30_000` dan `refetchOnWindowFocus: false` pada `useQuery(["plan", ...])`, serta ambil `extraction_id` dari `postings` untuk menyalakan tautan **`Lembar bedah`** pada Stepper 3-tahap!

### 5.2 Layout Baru `/peta/[postingId]` (Seimbang, Bersih & Inline-Actionable)
```text
Desktop (1440px):
+-----------------------------------------------------------------------------+
| ← Papan lamaran   [✓ 1 Lembar bedah → ✓ 2 Cek kelayakan → 3 Peta persiapan] |
+-----------------------------------------------------------------------------+
| Hero Deep Navy (Judul, Perusahaan, Tenggat / Countdown, Progres % + Maskot) |
+-----------------------------------------------------------------------------+
| Jalur Tenggat (Adaptif!):                                                   |
|  • Jika BELUM ada tenggat → Banner ringkas 1 baris:                         |
|    "Belum ada tenggat lamaran. Atur tanggalnya agar jadwal tugas otomatis   |
|     terhitung mundur."  [ input date ] [ Simpan tenggat ]                   |
|  • Jika SUDAH ada tenggat → Timeline tonggak + [Simpan ke Kalender]         |
+-----------------------------------------------------------------------------+
| Kolom Kiri (flex-1, seimbang!)          | Kolom Kanan (340px, ringkas!)     |
| 1. Daftar tugas persiapan               | 1. Tambah tugas sendiri           |
|    - Filter 1 baris: Semua · Belum ·    |    (placeholder singkat rapi!)    |
|      Selesai                            | 2. Pengaturan peta                |
|    - Baris tugas bersih (tanpa badge    |    - Tenggat lamaran              |
|      "Dari templat" & tanpa 5 input     |    - Jalur magang (+ konfirmasi!) |
|      dd/mm/yyyy berjejer; klik tanggal  | 3. Lanjut eksekusi                |
|      untuk edit inline + edit/hapus     |    - Buka papan lamaran           |
|      aman dengan Undo/Konfirmasi)       |    - Latihan wawancara            |
| 2. Panduan magang kampus (PDF / teks)   |                                   |
| 3. Catatan pribadi lamaran              |                                   |
+-----------------------------------------------------------------------------+
```

### 5.3 Polish Detail Kecil `/peta/[postingId]`
- **Hilangkan Jargon:**
  - `Tambahkan ke Kalender (.ics)` → **`Simpan ke Kalender`**.
  - Hapus badge `"Dari templat"` pada tugas bawaan; tampilkan badge hanya untuk tugas khusus (`gap` → `"Dari cek kelayakan"`, `guide` → `"Dari panduan kampus"`, `user` → `"Tugas pribadimu"`).
  - `"dibaca 100% lokal di browsermu"` → `"diproses langsung di perangkatmu tanpa diunggah ke server"`.
  - Placeholder `"Contoh: minta tanda tangan dosen pembimbing"` → **`"Contoh: Minta tanda tangan dosen"`** (tidak terpotong).
- **Baris Tugas Tidak Seperti Excel:**
  - Setiap tugas tampil bersih: checkbox `44px`, judul + deskripsi singkat, chip tanggal interaktif (`Atur tanggal` atau `12 Jan · Mendesak` — baru membuka input `type="date"` saat diklik!), tombol ubah judul, dan tombol hapus dengan **dialog konfirmasi singkat atau Toast Undo** (tidak langsung lenyap permanen!).
- **Konfirmasi Ubah `Jalur magang`:**
  - Saat mahasiswa memilih jalur lain di dropdown, buka dialog konfirmasi singkat: *"Ganti ke jalur [X]? Daftar tugas bawaan akan disesuaikan. Tugas yang sudah selesai dan tugas buatanmu tetap aman."*
- **Filter Mobile `390px` 1 Baris:**
  - Gunakan label singkat `"Semua"`, `"Belum"`, `"Selesai"` agar ketiga pill selalu rapi dalam 1 baris tanpa membungkus canggung.

---

## 6. Peta Eksekusi Bertahap (4 Step)

- [ ] **Step 1 — Fondasi Lintas Halaman & Pematangan `/papan`:**
  - Migrasi `20261231160000_flexible_application_status.sql` + `status.ts` + update `docs/01` & `docs/13` + `ApplicationStepper` klik-langsung + layout Kanban lapang & Mode Daftar + kartu bersih menu `⋯` + fix `@dnd-kit` hydration + fix kontras `Bandingkan` + fix CTA `/bedah` + fix hero/filter mobile + Toast Undo + tes unit.
- [ ] **Step 2 — Pematangan `/kelayakan/[id]`:**
  - Pisahkan `evaluatedCriteria` vs `unstatedCriteria` (pembilang akurat + badge `"Tidak disyaratkan"`), fix `actionHref` (`wait_semester`/`choose_other_posting`/`consider_other_posting` → `/lowongan`, `complete_profile` → `/akun#edit-profil`), copy adaptif untuk penghalang mutlak, hapus jargon (*Versi mesin e1*, bobot mentah → *Utama/Pendukung*), mobile card view untuk tabel keterampilan, ringkas header & tambah CTA cepat mobile, update `copy/eligibility.json` + `pnpm sync:copy` + tes unit.
- [ ] **Step 3 — Pematangan `/peta/[postingId]`:**
  - Fix urutan kronologis tugas (`generator.py` + `plan_service.py` + `pytest`), deduplikasi fetch `POST /plan`, query `extraction_id` untuk stepper klik-langsung, banner inline *"Atur tenggat"* saat tenggat kosong, seimbangkan layout 2 kolom desktop (pindah *Panduan kampus* & *Catatan pribadi* ke kolom kiri), bersihkan baris tugas & chip tanggal inline, konfirmasi ganti jalur magang & konfirmasi/Undo hapus tugas, bersihkan jargon & placeholder, tes unit.
- [ ] **Step 4 — Verifikasi Global & Audit Live Chrome (`1440×900` + `390×844`):**
  - Jalankan `packages/ai` (`ruff`, `mypy`, `pytest`), `apps/api` (`ruff`, `mypy`, `pytest`), `apps/web` (`check:tokens`, `lint`, `typecheck`, `vitest`, `build`).
  - Uji live di Chrome pada `/papan`, `/kelayakan/5b70ad77-2854-4cd9-bab2-eaf54562e7b1`, dan `/peta/5b70ad77-2854-4cd9-bab2-eaf54562e7b1` (Desktop `1440px` + Mobile `390px`): pastikan **0 console/hydration error**, **0 teks terpotong**, **0 kontras rusak**, urutan tugas kronologis benar, dan **0 `overflowX`**.

---

## 7. Log Eksekusi

| Step | Status | Tanggal | Ringkasan Bukti & Verifikasi |
| :--- | :--- | :--- | :--- |
| Blueprint Audit & Rancangan | Selesai | 2026-12-31 | Audit live Chrome 3 halaman (Desktop 1440 + Mobile 390) + bedah DB/API/Web; menyusun `docs/22-pematangan-papan-kelayakan-peta.md` |
| Step 1 — Fondasi & `/papan` | Belum | — | — |
| Step 2 — `/kelayakan/[id]` | Belum | — | — |
| Step 3 — `/peta/[postingId]` | Belum | — | — |
| Step 4 — Verifikasi & Live QA | Belum | — | — |
