# 16 — Audit Menyeluruh Putaran 2 (UI/UX, Alur Mahasiswa, Visual Anti-Slop, Engine AI, Backend & Dataset)

**Tanggal audit:** 27 Desember 2026  
**Posisi repo yang diaudit:** `main` pada commit `ec51942` (pasca-PR #88)  
**Metode audit (nyata, bukan tebakan):**
1. **Klik langsung seluruh halaman di browser Chromium (Playwright)** pada desktop `1440×900` dan mobile `390×844` terhadap web produksi lokal (`localhost:3000`) + FastAPI live (`127.0.0.1:8000` + Gemini `gemini-3.5-flash-lite`) + Supabase Cloud (`rngouyalnawtnqvnuxjt`), untuk **mode tamu** maupun **pengguna masuk** (`/` → `/masuk` → `/mulai` 3 langkah → `/beranda` → `/akun` → tempel lowongan → `/hasil/[id]` → konfirmasi → `/kelayakan/[id]` → `/peta/[postingId]` → dialog panduan → `/papan` → `/latihan` S6 & S7 → `/privasi` → `/404`).
2. **Inspeksi visual screenshot halaman penuh** (`39` halaman/keadaan) + **audit otomatis axe-core WCAG 2A/AA** + **penghitungan pola berulang / AI-slop** + **inspeksi kode engine AI, normalizer, kelayakan, dataset, prompt, API, dan migrasi DB**.
3. Kelanjutan langsung dari [15-audit-celah-dan-perbaikan.md](15-audit-celah-dan-perbaikan.md) (Batch 1–8 + Polish Penutup, PR #74–#83 sudah selesai).

Dokumen ini menjadi **daftar induk perbaikan jujur** sebelum masuk ke deploy publik (Fase 9). Tidak ada klaim "aman" atau "sudah bagus" — setiap celah yang terasa saat produk benar-benar dipakai mahasiswa tercatat di sini beserta bukti berkas, baris kode, dan urutan eksekusinya.

---

## 1. Ringkasan Eksekutif — Peta 6 Klaster Temuan Nyata

| # | Klaster Audit | Jumlah Temuan | Keparahan Tertinggi | Masalah Paling Kerasa oleh Mahasiswa / Juri |
|---|---|---:|---|---|
| **1** | **Bug Kritis Alur, Aksesibilitas & Render Visual (Temuan Browser Live)** | 9 (`MAT-01`–`MAT-03`, `UX-01`–`UX-06`) | **P0 (Bloker)** | Konfirmasi URL/Poster gagal **422** saat izin simpan teks ON; **3 pelanggaran axe-core baru** (1 Critical `#poster-upload` tanpa label, 6 Serious `label-content-name-mismatch`, 1 Serious `aria-prohibited-attr`); **React hydration error** di mobile `/akun` & `/`; sticky dock `HasilView` memakai `backdrop-blur` & salah offset breakpoint `sm:` vs `md:`; **3 kotak gambar kosong** saat render awal karena lazy-load; peringatan konsol LCP `/images/shots/hasil.png`. |
| **2** | **Alur Mahasiswa Membingungkan, Copy Kontradiktif & Integrasi Putus** | 9 (`UX-07`–`UX-15`) | **P1 (Bingung Pakai)** | FAQ Landing Page masih bilang *"poster segera hadir"* padahal tab Unggah Poster sudah aktif; user yang **sudah login** kalau balik ke `/` tetap melihat tombol *"Masuk"* & *"Belum ada lamaran"*; `/beranda` user login masih menampilkan teks *"Tanpa akun..."*, membocorkan email mentah, dan menyembunyikan IPK; `/mulai` bertanya *"kuliah di mana"* (terdengar minta nama kampus); `/hasil` & `/kelayakan` memajang jargon dev `pipeline r1+ner:none+...` & `$0.0034`; alasan kelayakan punya bullet mentah + **titik dobel (`..`)**; `/akun` tidak punya chip skill & tidak memberi tahu pengingat email belum aktif. |
| **3** | **Audit Visual & Pola "AI Slop" (Terukur di Kode & Screenshot)** | 5 (`SLOP-01`–`SLOP-05`) | **P1–P2 (Kualitas UI)** | **31 penempatan maskot burung hantu** tersebar di 20 berkas (termasuk avatar Pewawancara HR!); **22 span siku dekoratif** (`border-t-2 border-r-2`) diulang di semua header; **22 tautan tombol raw duplikat** bukan `<Button asChild>`; landing page terlalu panjang (**6.970 px** desktop / **10.223 px** mobile) + watermark footer raksasa; timeline mobile terpotong & tombol `Simpan` pengaturan peta ambigu. |
| **4** | **Kematangan Engine AI, Kelayakan, Dataset & Backend/DB** | 11 (`MAT-04`–`MAT-08`, `ENG-01`–`ENG-06`) | **P0 (Inti Produk)** | Taksonomi backend cuma **5 jurusan & 20 skill** (mayoritas prodi Indonesia salah dicap `belum_layak` & CV parser melewatkan 70%+ skill); `extract_image.py` **0 verifikasi kutipan bukti** (langgar Aturan Emas #2!); tanpa Multi-Key LLM Failover (3/20 galat di `0.2.0`); `NER_MODEL_PATH` belum disambung di FastAPI; Tier 1 salah tangkap `"online"`→`remote` & selalu menimpa angka Tier 3; `skill_score=0%` menyesatkan saat lowongan tanpa syarat skill; `golden.jsonl == smoke.jsonl` identik (0 held-out); `pg_cron` & email belum aktif di Cloud. |
| **5** | **Fitur Produk & Ruang Latihan yang Belum Lengkap** | 7 (`MAT-09`–`MAT-15`) | **P1–P2 (Kelengkapan)** | Belum bisa drop **PDF panduan kampus** lokal; belum bisa **hapus lamaran** di Papan; belum ada tombol 1-klik **"Latihan untuk lowongan ini"** (`?posting=`); riwayat sesi latihan S6 belum bisa dibuka detail S8-nya; bank pertanyaan monoton; belum ada reaksi adaptif & 3D VRM; state memori single-worker belum siap multi-worker. |
| **6** | **Asisten Percakapan NLP Lokal & Agentic UI ("Otak Asisten INTERNSYNC")** | 4 (`MAT-16`–`MAT-19`) | **P1 (Diferensiasi PKM-KI)** | Belum ada asisten percakapan bahasa mahasiswa Indonesia (gaul, slang, singkatan) yang dilatih terukur (**bukan wrapper API LLM**), 100% privasi-lokal tanpa kirim profil ke AI eksternal, dengan UI hybrid popout/full-screen, animasi log aksi nyata, auto-navigasi halaman, dan anti-overfitting ketat. |

---

## 2. Daftar Rinci Temuan Jujur (Terverifikasi dari Browser, Kode & Eval)

### Klaster 1 — Bug Kritis Alur, Aksesibilitas & Render Visual (Temuan Browser Live)

#### `MAT-01` (P0) — Konfirmasi ekstraksi URL & Poster gagal `HTTP 422` saat izin *"Simpan teks lowongan"* aktif
- **Lokasi:** `apps/web/app/_components/s0-workbench.tsx:69-82`; `apps/web/app/hasil/[id]/hasil-client.tsx:63-70`; `apps/web/app/hasil/tamu/page.tsx`; `apps/api/app/confirm_service.py:137-138, 178, 195-210`
- **Masalah nyata:** `S0Workbench` menyimpan `"https://..."` / `"Poster: file.png"` sebagai `sourceText` di `sessionStorage`. Saat izin `store_posting_text` ON dan user menekan **Konfirmasi hasil**, backend mencocokkan SHA-256 string tersebut dengan `extractions.text_hash` (hash teks halaman HTML / bytes poster) → **HTTP `422 validation_error`** dan lamaran gagal total dikonfirmasi.
- **Perbaikan:** Pisahkan metadata tampilan (`sourceMode`, `sourceLabel`, `posterPreview`) dari `rawText` sah. Hanya kirim `source_text` bila `sourceMode === "text"` atau bila API mengembalikan teks terbersihkan URL yang hash-nya identik. Untuk `source_type="image"`, `source_text` selalu `null`.

#### `MAT-02` (P1) — Panel kanan Lembar Bedah kosong untuk Poster & Tautan Publik
- **Lokasi:** `apps/web/app/_components/s0-workbench.tsx:69-82`; `apps/web/app/hasil/_components/hasil-view.tsx:54-82`; `apps/web/lib/extraction/session-store.ts`
- **Masalah nyata:** Setelah ekstraksi dari Poster atau URL, panel kanan hanya menampilkan 1 baris `"Poster: file.png"` atau URL mentah sehingga mahasiswa tidak bisa mengecek kutipan terhadap poster/halaman aslinya.
- **Perbaikan:** Tampilkan pratinjau poster lokal sementara (di memori/session tab, 0 byte ke server) untuk `image`, dan kembalikan `extracted_text` sementara pada respons ekstraksi `url` (tidak disimpan ke DB tanpa consent) agar sorotan `EvidenceText` menyala penuh.

#### `MAT-03` (P2) — `/hasil/[id]` yang sudah `confirmed` tidak punya tombol pintas ke `/kelayakan/[posting_id]`
- **Lokasi:** `apps/web/app/hasil/[id]/hasil-client.tsx:147-163`; `apps/api/app/routers/extractions.py`
- **Masalah nyata:** Saat mahasiswa membuka ulang `/hasil/[id]` yang sudah dikonfirmasi, tombol konfirmasi nonaktif dan hanya mengarah ke Papan, bukan langsung ke halaman Kelayakan lowongan itu.
- **Perbaikan:** Kembalikan `posting_id` opsional dari `GET /v1/extractions/{id}` saat `confirmed` dan pasang tombol langsung **"Lanjut cek kelayakan →"**.

#### `UX-01` (P0 — Axe Critical) — Input unggah poster `#poster-upload` tidak punya label aksesibel
- **Lokasi:** `apps/web/app/_components/s0-workbench.tsx:256-261`
- **Bukti audit live:** Playwright + axe-core pada tab **Unggah poster** melaporkan **`label (critical) x1: #poster-upload`** dan ukuran target `1x1:INPUT` (input file tersembunyi tanpa `<label htmlFor="poster-upload">` atau `aria-label`).
- **Perbaikan:** Tambahkan `aria-label="Pilih berkas poster lowongan (PNG, JPG, atau WebP)"` atau hubungkan `<label htmlFor="poster-upload">` yang sah, serta tambahkan `sr-only` sesuai pola `CvImportCard`.

#### `UX-02` (P1 — Axe Serious ×6) — Ketidakcocokan nama tombol `"Isi sendiri"` vs `aria-label="Ubah ..."` di Lembar Bedah
- **Lokasi:** `apps/web/app/hasil/_components/hasil-view.tsx:767, 832`
- **Bukti audit live:** Playwright + axe-core pada `/hasil/tamu` melaporkan **`label-content-name-mismatch (serious) x6`** (mis. `button[aria-label="Ubah Durasi (bulan)"]` dengan teks tampak `"Isi sendiri"`). Pembaca layar / kontrol suara gagal mencocokkan perintah suara dengan label tombol.
- **Perbaikan:** Selaraskan `aria-label` dengan teks tampak: saat kosong pakai ``aria-label={`Isi sendiri ${label}`}``, saat berisi pakai ``aria-label={`Ubah ${label}`}``.

#### `UX-03` (P1 — Axe Serious) — `div[aria-label="Memuat lembar bedah"]` tanpa role ARIA di `HasilSkeleton`
- **Lokasi:** `apps/web/app/hasil/_components/hasil-skeleton.tsx`
- **Bukti audit live:** Playwright + axe-core saat memuat `/hasil/[id]` melaporkan **`aria-prohibited-attr (serious) x1: div[aria-label="Memuat lembar bedah"]`**.
- **Perbaikan:** Tambahkan `role="status" aria-busy="true"` (atau pakai `<span className="sr-only">Memuat lembar bedah…</span>`) pada pembungkus skeleton di seluruh halaman (`HasilSkeleton`, `BerandaSkeleton`, `EligibilitySkeleton`, `PetaSkeleton`).

#### `UX-04` (P1 — Console Error) — React Hydration Mismatch pada viewport mobile (`390×844`) di `/akun` dan `/`
- **Lokasi:** Terdeteksi di konsol browser live (`[console:auth-m] error`) pada `/akun` dan `/` saat viewport mobile; suspek kuat komponen klien yang merender kondisi berbeda antara SSR & klien (`new Date()` di `papan-client.tsx:33`/`peta-client.tsx:91`/`application-card.tsx:61` atau `useSyncExternalStore` / state breakpoint / Radix ID).
- **Masalah nyata:** Setiap kali mahasiswa membuka `/akun` atau `/` di HP, React mencetak error hidrasi penuh di konsol dan me-re-render pohon komponen.
- **Perbaikan:** Reproduksi di `next dev` (untuk mendapatkan diff atribut persis), selaraskan render awal SSR & klien (gunakan `useEffect` / `suppressHydrationWarning` hanya jika perlu untuk tanggal/waktu lokal, atau stabilkan state awal sebelum mount), lalu verifikasi 0 error konsol di Playwright mobile & desktop.

#### `UX-05` (P1 — Layout & Larangan Desain) — Sticky dock bawah `HasilView` memakai `backdrop-blur` & salah breakpoint offset
- **Lokasi:** `apps/web/app/hasil/_components/hasil-view.tsx:1073`
  ```tsx
  <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-line bg-white/95 px-4 py-2.5 shadow-float backdrop-blur sm:bottom-0 sm:px-6 sm:py-3">
  ```
- **Masalah nyata:**
  1. Memakai `backdrop-blur` dan `bg-white/95`, padahal `docs/06-ui-ux-desain.md` §2 secara eksplisit **melarang glassmorphism/backdrop-blur**.
  2. Breakpoint `sm:bottom-0` (640 px) tidak selaras dengan `AppTabBar` (`md:hidden`, 768 px), dan di rute `/hasil/tamu` (yang tidak memiliki `AppTabBar`? Cek layout `/hasil`!), offset `3.5rem` menimbulkan celah kosong melayang atau menimpa tab bar di rentang `640–767 px`. Di layar panjang desktop, dock tetap terasa memotong panel kutipan kiri saat di-scroll.
- **Perbaikan:** Ganti `bg-white/95 backdrop-blur` → `bg-white` solid, samakan breakpoint offset bawah tepat dengan visibilitas `AppTabBar` (`md:bottom-0`), dan pastikan padding bawah kontainer halaman cukup sehingga kartu terakhir tidak pernah tertutup dock.

#### `UX-06` (P1 — Visual & Kinerja LCP) — 3 kotak gambar kosong saat initial render + peringatan LCP konsol
- **Lokasi:**
  - `apps/web/app/_components/landing/story-scroll.tsx` (`/images/shots/hasil.png` memicu peringatan Next.js konsol: *Image detected as LCP, add `loading="eager"` / `priority`*)
  - `apps/web/app/_components/landing/privacy-flow.tsx:58` (`owl-vault.jpg` tampak kotak navy kosong pada full-page render `g-d-landing.png`)
  - `apps/web/app/page.tsx:142` (`owl-cta.jpg` tampak kotak abu kosong pada full-page render `g-d-landing.png`)
  - `apps/web/app/(app)/kelayakan/[id]/_components/eligibility-ledger.tsx:85-86` (kotak gambar maskot di header navy kosong di `a-d-kelayakan.png`!)
- **Masalah nyata:** Gambar di atas lipatan (`/kelayakan/[id]`) dan gambar utama landing page dibiarkan `loading="lazy"` default tanpa placeholder/prioritas, mengakibatkan kotak kosong mencolok saat halaman baru dibuka atau saat di-scroll cepat.
- **Perbaikan:** Tambahkan `priority` / `loading="eager"` pada gambar hero & header above-the-fold, kurangi penggunaan gambar maskot yang berlebihan (lihat `SLOP-01`), dan pastikan setiap `<Image>` punya ukuran/rasio stabil & fallback solid.

---

### Klaster 2 — Alur Mahasiswa Membingungkan, Copy Kontradiktif & Integrasi Putus

#### `UX-07` (P1 — Kontradiksi Langsung!) — FAQ Landing Page masih mengklaim *"Unggah poster segera hadir"*
- **Lokasi:** `apps/web/lib/copy/landing.ts:289-293`
  > *"Apakah sudah bisa unggah poster lowongan dari Instagram?"*
  > *"… Fitur pembacaan gambar/poster masih ditandai segera hadir karena kami sedang menyiapkan pengujian akurasinya pada golden set terlebih dulu."*
- **Masalah nyata:** Di halaman yang sama tepat di atasnya, tab **"Unggah poster"** sudah aktif dan bisa dipakai! Mahasiswa & juri yang membaca FAQ langsung bingung mana yang benar.
- **Perbaikan:** Perbarui jawaban FAQ secara jujur: unggah poster PNG/JPG/WebP (maks 5 MB) sudah aktif (diproses langsung tanpa disimpan ke disk), disertai catatan jujur bahwa hasil pembacaan poster tetap wajib diperiksa ulang di Lembar Bedah dan pengujian pada kumpulan poster nyata sedang dilanjutkan.

#### `UX-08` (P1 — Alur User Login Rusak) — Pengguna yang SUDAH login dilempar ke Landing Page tamu (`/`) yang terus menyuruh *"Masuk"*
- **Lokasi:**
  - `apps/web/app/(app)/papan/papan-client.tsx:135, 272` (`href="/"` untuk *"Tempel lowongan baru"*)
  - `apps/web/app/hasil/_components/hasil-view.tsx` (`Kembali ke beranda` → `href="/"`)
  - `apps/web/app/page.tsx:21, 53-83, 130-135` (`LandingNavbar` selalu tampilkan tombol `"Masuk"`, sidebar `"Lamaran terakhir"` selalu tampilkan `"Belum ada lamaran · Masuk untuk menyimpan"`)
- **Masalah nyata:** Begitu mahasiswa masuk dan mengklik *"Tempel lowongan baru"* dari `/papan` atau *"Kembali ke beranda"* dari `/hasil/[id]`, ia malah dilempar ke `/` sepanjang 6.970 px yang menampilkan tombol **"Masuk"** dan **"Belum ada lamaran"** — bikin mahasiswa mengira sesinya tiba-tiba logout atau lamarannya hilang!
- **Perbaikan:**
  1. Seluruh tautan kerja untuk pengguna masuk (`/papan`, `/hasil/[id]`, `/kelayakan/[id]` *"Cari lowongan lain"*) arahkan ke **`/beranda`**, bukan `/`!
  2. Buat `LandingNavbar` & kartu *"Lamaran terakhir"* di `/` sadar-sesi (jika sudah login, tombol *"Masuk"* berubah jadi **"Buka Beranda Kerja"** + avatar, dan kartu *"Lamaran terakhir"* memuat ringkasan lamaran atau tombol ke `/beranda`).

#### `UX-09` (P1 — Copy Salah Konteks & Data Hilang) — `/beranda` pengguna login masih menampilkan copy tamu, membocorkan email, dan menyembunyikan IPK
- **Lokasi:** `apps/web/app/(app)/beranda/page.tsx:45, 59-67, 99, 103`; `apps/web/app/_components/s0-workbench.tsx` (helper bawah tombol *"Baca lowongan"*)
- **Masalah nyata (terlihat jelas di `a-d-beranda.png`):**
  1. Di bawah tombol `"Baca lowongan"` pada `/beranda` (sudah login!), muncul teks tamu: *"Minimal 40 karakter. **Tanpa akun**, hasil tetap bisa dicoba selama 60 menit..."*.
  2. Eyebrow header mencetak alamat email mentah: `Beranda kerja · audit.internsync...@mailinator.com` (kurang ramah, kepanjangan, rawan bocor saat mahasiswa screenshot layar untuk berbagi/demo).
  3. Query `profiles` di `beranda/page.tsx:45` lupa mengambil kolom **`gpa`** dan **`final_year`**, sehingga kartu `Profil kelayakan` hanya menampilkan `Teknik Industri | Semester 5 | 1 keterampilan | 1 dokumen` tanpa **IPK (`3,40`)** padahal user baru saja mengisinya!
- **Perbaikan:** Oper prop `signedIn` ke `S0Workbench` untuk menampilkan pesan konteks login (*"Hasil bedah tersimpan di akunmu. Teks asli tidak disimpan kecuali izinnya kamu nyalakan di Akun."*), hapus email mentah dari header `/beranda`, dan tambahkan `gpa` + `final_year` ke query & ringkasan `Profil kelayakan`.

#### `UX-10` (P1 — Jargon Teknis Mentah di Header Produk) — Mahasiswa disuguhi string internal pipeline & biaya USD
- **Lokasi:**
  - `apps/web/app/hasil/_components/hasil-view.tsx:946-949`: `Lembar bedah · pipeline r1+ner:none+llm:gemini-3.5-flash-lite+p:061a88bc · $0.0034`
  - `apps/web/app/(app)/kelayakan/[id]/_components/eligibility-ledger.tsx:184`: `Mesin aturan deterministik · tanpa LLM · versi e1`
- **Masalah nyata:** Mahasiswa S1 jurusan Komunikasi/Manajemen/Hukum tidak paham apa itu `r1+ner:none+llm:gemini-3.5-flash-lite+p:061a88bc` atau `$0.0034` — terlihat seperti alat debug developer, bukan produk siap pakai.
- **Perbaikan:** Di header utama gunakan bahasa manusia singkat (*"Lembar bedah · 11 dari 17 bidang terbaca"* / *"Diperiksa oleh aturan pasti · tanpa AI"*). Pindahkan detail teknis (`pipeline_version`, `engine_version`, latensi) ke dalam panel akordeon *"Detail teknis pembacaan"* / *"Bagaimana ini dihitung?"* agar juri PKM-KI tetap bisa mengaudit transparansi tanpa mengotori header mahasiswa.

#### `UX-11` (P1 — Kalimat Alasan Kelayakan Rusak: Bullet Mentah + Titik Dobel `..`)
- **Lokasi:** `packages/ai/src/internsync_ai/eligibility/hard.py:30-38`; `copy/eligibility.json`
- **Bukti live (`a-d-kelayakan.png`):**
  > `"Jurusanmu Teknik Industri tidak termasuk syarat - Mahasiswa aktif jurusan Ilmu Komunikasi, minimal semester 5 ke atas.."`
- **Masalah nyata:** `_requirement_text()` langsung menempelkan `evidence.quote` mentah (lengkap dengan prefix bullet `"- "`, titik penutup `"."`, dan klausa semester yang ikut satu kalimat), lalu ditempel ke templat `"tidak termasuk syarat {r}."` → menghasilkan bullet mentah, klausa salah bidang, dan **titik dobel `..`**.
- **Perbaikan:** Untuk `accepted_majors`, `min_semester`, dan `min_gpa`, format `requirement` dari **nilai terstruktur yang sudah dibersihkan** (`"Ilmu Komunikasi"`, `"minimal semester 5"`, `"minimal IPK 3,00"`), bukan kutipan mentah sebaris penuh; tetap simpan kutipan bukti untuk tampilan pendukung, dan selalu pangkas titik akhir sebelum menyisipkan `{r}` ke templat kalimat.

#### `UX-12` (P1 — Copy Onboarding Menyesatkan) — `/mulai` bertanya *"Kamu kuliah di mana dan semester berapa?"*
- **Lokasi:** `apps/web/app/mulai/mulai-wizard.tsx` / `apps/web/lib/copy/onboarding.ts`
- **Bukti live (`a-d-mulai-1.png`):** Heading langkah 1 berbunyi **"Kamu kuliah di mana dan semester berapa?"**, padahal kolom di bawahnya adalah **"Program studi"** (bukan nama kampus — karena Aturan Emas & privasi sengaja tidak mengumpulkan nama kampus).
- **Perbaikan:** Ubah heading menjadi **"Apa program studimu dan semester berapa sekarang?"** + tambahkan saran autocomplete jurusan dari taksonomi terpadu agar mahasiswa tidak salah ketik.

#### `UX-13` (P1 — Pengalaman `/akun` Lebih Buruk dari `/mulai` + Saklar Pengingat Tanpa Info Status)
- **Lokasi:** `apps/web/app/(app)/akun/akun-form.tsx`
- **Masalah nyata (terlihat di `a-d-akun.png`):**
  1. Di `/mulai` langkah 2, mahasiswa memilih keterampilan dengan **chip interaktif** yang nyaman; tapi di `/akun`, kolom keterampilan mendadak turun kelas jadi **input teks dipisah koma polos** (`"excel"`) tanpa saran chip!
  2. Saklar **"Pengingat tenggat — Kirim pengingat H-7, H-3, dan H-1"** bisa dinyalakan mahasiswa seolah langsung aktif mengirim email, padahal saat layanan email (`EMAIL_API_KEY`/`EMAIL_FROM`) belum aktif, tidak ada pemberitahuan jujur di UI.
- **Perbaikan:** Ekstrak komponen bersama `<SkillPicker>` (chip taksonomi + tambah bebas) untuk dipakai di `/mulai` dan `/akun`; tambahkan status/catatan jujur bila fitur email pengingat sedang dalam mode uji / belum aktif di server.

#### `UX-14` (P2 — Kartu Papan Redundan & Kurang Tautan Kelayakan)
- **Lokasi:** `apps/web/components/domain/application-card.tsx`
- **Bukti live (`a-d-papan.png`):**
  1. Kartu di dalam kolom `Persiapan` tetap menampilkan pil abu-abu `"Persiapan"` lagi (duplikasi nama kolom).
  2. Kartu hanya punya tautan `"Peta persiapan →"` — tidak ada pintasan kembali ke **`/kelayakan/[id]`** (mahasiswa harus klik ke Peta dulu lalu klik `"Kembali ke kelayakan"`).
- **Perbaikan:** Hapus pil status redundan saat kartu tampil di `KanbanBoard` desktop (pertahankan hanya di tampilan daftar `BoardList` mobile / filter `"Semua"`), dan tambahkan tautan ringkas `"Kelayakan"` berdampingan dengan `"Peta persiapan"`.

#### `UX-15` (P2 — Label Inggris & Tombol Akhiri Prematur di Ruang Latihan S7)
- **Lokasi:** `apps/web/app/(app)/latihan/_components/avatar-stage-2d.tsx`; `apps/web/app/(app)/latihan/_components/practice-room-client.tsx`
- **Bukti live (`a-d-latihan-s7.png`):**
  1. Di dalam kotak pertanyaan penguji tertulis **`Caption pertanyaan`** (campur bahasa Inggris; seharusnya *"Pertanyaan penguji"*).
  2. Tombol **"Akhiri & lihat rangkuman"** langsung aktif saat `Giliran dijawab: 0` tanpa peringatan — kalau mahasiswa tidak sengaja menekan tombol itu sebelum menjawab satu pertanyaan pun, sesi langsung selesai dengan rubrik kosong/fallback.
  3. Di S6 (`/latihan`) dan `/hasil/[id]`, tautan inline `halaman Akun` memiliki ukuran sentuh `81×14 px` (jauh di bawah batas target sentuh `44 px` bila dipandang sebagai kontrol tersendiri).
- **Perbaikan:** Ganti `"Caption pertanyaan"` → `"Pertanyaan penguji"`; saat `answeredTurns === 0`, ubah tombol menjadi **"Batalkan sesi"** (atau tampilkan konfirmasi *"Kamu belum menjawab satu pertanyaan pun. Yakin akhiri sesi?"*); perbesar padding sentuh tautan aksi.

---

### Klaster 3 — Audit Visual & Pola "AI Slop" (Terukur dari Grep & Screenshot)

#### `SLOP-01` (P1) — Overuse Maskot Burung Hantu (31 penempatan di 20 berkas!)
- **Lokasi:** Terukur lewat grep langsung: **31 pemanggilan `/images/mascot/*`** di **20 berkas** (`page.tsx`, `hero-dissection-stage.tsx`, `before-after-slider.tsx`, `eligibility-lab.tsx`, `privacy-flow.tsx`, `beranda/page.tsx`, `beranda-summary.tsx`, `mulai-wizard.tsx`, `akun-form.tsx`, `hasil-view.tsx`, `hasil-client.tsx`, `hasil/tamu/page.tsx`, `eligibility-ledger.tsx`, `eligibility-client.tsx`, `peta-view.tsx`, `peta-client.tsx`, `papan-client.tsx`, `avatar-stage-2d.tsx`, `practice-room-client.tsx`, `practice-summary-view.tsx`, `masuk/page.tsx`, `not-found.tsx`).
- **Masalah nyata:** Maskot 3D burung hantu yang sama muncul di **hampir setiap banner halaman, setiap empty state, setiap gate login, hingga menjadi avatar "Pewawancara HR" di Ruang Latihan**! Ini mengaburkan identitas visual *"Lembar Bedah"* (`docs/06`) dan terasa repetitif/templated.
- **Perbaikan:** Kurasi ketat penggunaan maskot hanya untuk **momen bernilai tinggi** (maks 5–6 titik strategis: Hero Landing, Before/After, Privasi, Empty State pertama/404, dan status kelayakan). Di halaman kerja harian (`/beranda`, `/papan`, `/peta`, `/akun`, `/hasil`), ganti kotak maskot repetitif di header dengan **ringkasan metrik/progres yang fungsional** (angka tenggat terdekat, progres tugas, rasio bidang terbaca). Untuk Ruang Latihan (`avatar-stage-2d.tsx`), ganti foto burung hantu dengan **ilustrasi vektor karakter penguji yang berbeda per persona** (Pewawancara HR / Dosen Penguji / Audiens Penanya) sambil menyiapkan Tahap 2 (3D VRM).

#### `SLOP-02` (P2) — 22 Span Siku Dekoratif (`border-t-2 border-r-2`) Diulang di Semua Header
- **Lokasi:** Terukur lewat grep: **22 elemen dekoratif siku** (`border-t-2 border-r-2` / `border-b-2 border-l-2`) muncul identik di setiap kartu header navy (`/beranda`, `/mulai`, `/akun`, `/hasil`, `/kelayakan`, `/peta`, `/papan`, `/latihan`, `/masuk`, landing).
- **Masalah nyata:** Pola "HUD/blueprint corner brackets" yang ditempel di semua kotak adalah salah satu ciri khas tampilan hasil generate AI generik.
- **Perbaikan:** Pertahankan maksimal di 1–2 komponen khas (mis. bingkai *workbench* atau panggung bedah utama), hapus dari header halaman aplikasi biasa agar lebih tenang, bersih, dan editorial.

#### `SLOP-03` (P2) — 22 Duplikasi Raw `<Link className="inline-flex min-h-11 ... bg-action">`
- **Lokasi:** Terukur lewat grep: **22 tombol tautan** menulis ulang kelas Tailwind mentah daripada memakai `<Button asChild>` (`apps/web/components/ui/button.tsx`).
- **Masalah nyata:** Gaya hover, radius, active state, dan jarak ikon mudah melenceng antar halaman.
- **Perbaikan:** Konsolidasikan seluruh tautan aksi primer/sekunder memakai `<Button asChild variant="primary|outline|ghost">`.

#### `SLOP-04` (P2) — Landing Page Terlalu Panjang (6.970 px desktop / 10.223 px mobile) + Watermark Raksasa
- **Lokasi:** `apps/web/app/page.tsx` (`g-d-landing.png` tinggi `6.970 px`; `g-m-landing.png` tinggi `10.223 px`), footer watermark `INTERNSYNC` raksasa di `page.tsx`.
- **Masalah nyata:** 9 section bertumpuk dengan padding `py-20 sm:py-28` membuat mobile melar sampai 10.000+ px (lebih dari 12 kali tinggi layar HP!). Mahasiswa hanya ingin langsung paham dalam 20 detik lalu mencoba kotak tempel.
- **Perbaikan:** Rapatkan ritme vertikal (`py-12 sm:py-16`), padatkan section yang tumpang tindih (Before/After + 4 Layar Nyata + Lab Kelayakan bisa lebih ringkas), rapikan footer tanpa watermark raksasa yang memakan ruang kosong, target tinggi desktop ≤ 4.800 px & mobile ≤ 6.500 px.

#### `SLOP-05` (P2) — Mobile Peta Persiapan (`a-m-peta.png`): Teks Timeline Terpotong & Pengaturan Peta Ambigu
- **Lokasi:** `apps/web/app/(app)/peta/[postingId]/_components/peta-view.tsx`; `apps/web/components/domain/route-timeline.tsx`
- **Bukti live (`a-m-peta.png`):**
  1. Pada `Jalur tenggat`, judul tugas dipotong elipsis `Perbarui profil dan keteram...` padahal ruang vertikal cukup untuk 2 baris.
  2. Pada kartu `Pengaturan peta`, tombol `Simpan` menempel di samping `Tenggat lamaran` (terlihat nonaktif), sedangkan dropdown `Jalur magang` di bawahnya tidak menjelaskan apakah perubahan langsung menyusun ulang tugas atau butuh klik `Simpan`.
- **Perbaikan:** Izinkan `line-clamp-2` pada label timeline vertikal mobile, dan buat form `Pengaturan peta` jelas (satu tombol *"Simpan pengaturan & perbarui peta"* di bawah kedua field, atau penjelasan langsung saat dropdown berubah).

---

### Klaster 4 — Kematangan Engine AI, Kelayakan, Dataset & Backend/DB

#### `MAT-04` (P0) — Taksonomi `schema/skills_taxonomy.yaml` terlalu kecil (hanya 5 jurusan & 20 keterampilan)
- **Lokasi:** `schema/skills_taxonomy.yaml:1-29`; `apps/web/lib/data/skills.json`; `apps/web/lib/profile/cv-parser.ts:35-68`; `packages/ai/src/internsync_ai/eligibility/{hard.py,engine.py}`
- **Masalah nyata:** Backend hanya mengenal **5 jurusan** & **20 skill** (padahal `cv-parser.ts` sudah mengenal 32 jurusan). Mahasiswa Teknik Industri, Hukum, Psikologi, Elektro, Sipil, Statistika, Sains Data, HI, Arsitektur, Farmasi, dll. gagal dicocokkan alias/rumpunnya (`belum_layak` palsu), dan CV parser lokal + `skill_score` melewatkan mayoritas skill industri modern (React, TypeScript, Node.js, Java, Go, Laravel, Flutter, Git, Docker, Tableau, Power BI, Google Analytics, Meta/Google Ads, Illustrator, Premiere Pro, CapCut, SAP, Accurate, Brevet Pajak, Audit, HRIS, Legal Research, Notion, Jira, dll.).
- **Perbaikan:** Perluas `schema/skills_taxonomy.yaml` menjadi **≥ 35 jurusan** (dengan rumpun `group` rapi) dan **≥ 90 keterampilan** lintas seluruh bidang kampus Indonesia, jadikan **satu sumber tunggal** untuk backend & frontend (`skills.json` + `majors`), dan pastikan `eval/skill_eval.py` tetap **Hard-Neg FP = 0/30**.

#### `ENG-01` (P0 — Pelanggaran Aturan Emas #2!) — `extract_image.py` Tidak Memverifikasi Kutipan Bukti Sama Sekali
- **Lokasi:** `packages/ai/src/internsync_ai/tier3_llm/extract_image.py:56-64`
- **Masalah nyata:** Berbeda dari `pipeline.run()` yang menjalankan `verify_evidence()`, fungsi `extract_from_image()` langsung mengembalikan `normalize_requirements(validated)` **tanpa mengecek apakah setiap bidang berstatus `ditemukan`/`ambigu` benar-benar memiliki minimal 1 kutipan `evidence` tak-kosong**. Bila model vision mengarang bidang dengan `evidence: []`, nilai karangan lolos langsung ke mahasiswa — melanggar Aturan Emas #2 (*"Setiap nilai hasil AI membawa kutipan bukti dari sumber"*).
- **Perbaikan:** Tambahkan fungsi `verify_image_evidence(requirements)` di `extract_image.py` (minimal: setiap bidang `ditemukan`/`ambigu` wajib memiliki ≥ 1 `Evidence` dengan `quote.strip()` non-kosong; bila kosong → turunkan ke `tidak_disebutkan`, `confidence ≤ 0.2`, `value=None`), plus tambah opsi verifikasi lintas-teks bila model mengembalikan transkripsi ringkas poster; tambahkan tes unit khusus di `packages/ai/tests/`.

#### `MAT-05` (P1) — Belum ada Multi-Key LLM Failover / Rotation
- **Lokasi:** `apps/api/app/config.py:22-28`; `apps/api/app/providers.py:11-20`; `packages/ai/src/internsync_ai/llm/openai_compatible.py`
- **Masalah nyata:** Benchmark live `0.2.0` masih mencatat **3/20 galat/fallback LLM** (`eval/reports/0.2.0-cascade-gemini-3.5-flash-lite.md:19`) walau pengguna sudah punya 2 kunci Gemini API (`apps/api/.env` bahkan menyimpan `# LLM_API_KEY_BACKUP` dalam komentar!).
- **Perbaikan:** Tambah env `LLM_API_KEYS` (dipisah koma, kompatibel mundur dengan `LLM_API_KEY`) + rotasi otomatis saat `429`/timeout/`5xx` di klien LLM tanpa pernah mencatat kunci ke log.

#### `MAT-06` (P1) — `NER_MODEL_PATH` belum disambung di `apps/api`
- **Lokasi:** `apps/api/app/config.py:30-31`; `apps/api/app/main.py:47-56`; `apps/api/app/extraction_service.py:194`
- **Masalah nyata:** `load_ner_model()` sudah ada di `packages/ai/src/internsync_ai/tier2_ner/`, tetapi `apps/api` tidak pernah memuat `settings.ner_model_path` atau mengirim `ner=` ke `pipeline.run()`.
- **Perbaikan:** Tambah `build_ner_model(settings)` di `providers.py` (lazy/fail-safe saat path kosong atau ONNX belum dipasang) dan teruskan ke `ExtractionService` → `pipeline.run(..., ner=self._ner)`.

#### `MAT-07` (P1) — Presisi Tier 1 Rules & 4 Bidang Lemah Cascade (`0.2.0`)
- **Lokasi:** `packages/ai/src/internsync_ai/tier1_rules/rules.py`; `prompts/extract_lowongan.md`; baseline `eval/reports/0.2.0-*.md`
- **Masalah nyata:**
  - Mode `rules` saja: `position F1=0.000`, `location F1=0.095`, `required_skills F1=0.274`, `accepted_majors F1=0.296`, `deadline F1=0.348`, `contact F1=0.571` (`core_f1=0.6483`).
  - Mode `rules,llm`: `preferred_skills F1=0.465`, `contact F1=0.571` (belum tangkap URL pendaftaran seperti `bit.ly`, `forms.gle`, `s.id`, `docs.google.com/forms`, `linktr.ee`), `field_area F1=0.647`, `location F1=0.667`.
- **Perbaikan:** Perkuat blok bullet kualifikasi/skill/jurusan, pola deadline, `contact` URL pendaftaran, pola `position`/`location` berpresisi tinggi, dan tajaman prompt `preferred_skills`/`field_area` → benchmark ulang `0.3.0` (target `rules`: `core_f1 ≥ 0.78`, `rules,llm`: `core_f1 ≥ 0.95`, `overall_f1 ≥ 0.88`, `galat 0/20`, `halluc 0%`).

#### `ENG-02` (P1) — `pipeline.py:79-80` Selalu Memenangkan Angka Tier 1 Secara Diam-Diam Walau Salah
- **Lokasi:** `packages/ai/src/internsync_ai/pipeline.py:79-80`; `packages/ai/src/internsync_ai/tier1_rules/rules.py:47-55, 211-230`
- **Masalah nyata:**
  1. `_DURATION` (`rules.py:51-55`) mengambil angka+`bulan/tahun` **pertama** di mana pun dalam teks (bisa salah tangkap *"kontrak kerja 1 tahun"*, *"evaluasi 3 bulan pertama"*, atau *"pengalaman min 1 tahun"* sebagai durasi magang!).
  2. `_START` (`rules.py:47-50`) menangkap kata umum `mulai` (bisa cocok frasa non-tanggal mulai magang).
  3. Di `pipeline.py:79-80`, `if name in NUMERIC_FIELDS: return base` membuat angka Tier 1 yang mungkin keliru **selalu mengalahkan Tier 3 tanpa menandai konflik**!
- **Perbaikan:** Perketat konteks `_DURATION` (tolak frasa `pengalaman ... tahun`, `usia ... tahun`) & `_START`; saat Tier 1 memiliki `confidence < 0.85` (atau `ambigu`) dan Tier 3 menemukan nilai berbeda dengan kutipan sah, tandai `ambigu` (dengan kedua kutipan) agar mahasiswa langsung melihat & memilih di Lembar Bedah!

#### `ENG-03` (P1) — False Positive `_WORK_MODE`: Kata `"online"` Memaksa Lowongan Onsite Jadi `"remote"`
- **Lokasi:** `packages/ai/src/internsync_ai/tier1_rules/rules.py:58-63`
  ```python
  re.compile(r"\b(remote|wfh|work\s+from\s+home|daring|online)\b", re.IGNORECASE), "remote"
  ```
- **Masalah nyata:** Lowongan WFO/onsite di Indonesia sangat sering menulis *"Pendaftaran online melalui link berikut"*, *"Seleksi/wawancara online"*, atau *"toko online"*. Karena pola `remote` dicek **sebelum** `onsite` di tuple `_WORK_MODE`, kata `"online"` langsung memicu `work_mode = "remote"` secara keliru!
- **Perbaikan:** Jangan cocokkan kata `"online"` berdiri sendiri; batasi pada konteks kerja (`kerja/magang/pelaksanaan/sistem online`, `full online`, `daring`, `remote`, `wfh`, `work from home`) dan cek `onsite`/`wfo`/`di kantor` tidak dikalahkan oleh frasa `"daftar online"` / `"interview online"`.

#### `ENG-04` (P1) — `skill_score = 0.0` Tampil `"0%"` Saat Lowongan Tidak Menyebutkan Keterampilan Sama Sekali
- **Lokasi:** `packages/ai/src/internsync_ai/eligibility/engine.py:175-180`; `apps/web/app/(app)/kelayakan/[id]/_components/eligibility-ledger.tsx:81`
- **Masalah nyata:** Ketika lowongan tidak mencantumkan `required_skills`, `preferred_skills`, maupun `field_area` (`breakdown == []`), `skill_score()` mengembalikan `0.0` dan UI menampilkan **"Kecocokan keterampilan: 0%"** dengan bilah kosong — mahasiswa mengira profilnya tidak cocok sama sekali padahal lowongan memang tidak menyebutkan syarat skill!
- **Perbaikan:** Bedakan `breakdown.length === 0` di UI (dan/atau `skill_score: null` atau penanda `has_skill_criteria`) agar menampilkan **"Tidak disebutkan di lowongan"** (netral), bukan `"0%"`.

#### `ENG-05` (P1 — Integritas Evaluasi PKM-KI) — `golden.jsonl` dan `smoke.jsonl` Identik 100% Byte-for-Byte
- **Lokasi:** `eval/golden/golden.jsonl` & `eval/golden/smoke.jsonl` (SHA-256 keduanya identik: `DC3ABD3AD86B7C37167638E2FFC85B6986DD9CD84C2A9691AF3BBA3AD62FCA4B`)
- **Masalah nyata:** Saat ini `smoke` (20 baris) dan `golden` (20 baris) adalah file yang sama persis — artinya **belum ada pembagian dev vs held-out test set**. Jika kita terus menyetel Tier 1 dan prompt pada 20 baris yang sama, ada risiko *overfitting* pada seed v0.
- **Perbaikan:**
  1. Saat melakukan tuning Batch B, tambahkan set pengujian regresi baru terpisah (`packages/ai/tests/fixtures/`) dari lowongan nyata beragam di luar `golden.jsonl` agar tidak menghafal seed v0.
  2. Begitu ekspansi `MAT-08` (100–150 lowongan publik berlabel ganda manusia) selesai, pisahkan jelas `smoke.jsonl` (20 baris) vs `golden.jsonl` (100–150 baris) & kunci `GOLDEN.sha256` lewat ADR.

#### `ENG-06` (P1 — Operasional Cloud) — Pengingat Email & Auto-Purge Retensi Belum Aktif di Supabase Cloud
- **Lokasi:** `supabase/migrations/20261215100507_init.sql:233-237` (komentar `pg_cron`); `apps/api/.env` (`EMAIL_FROM=""`, `EMAIL_API_KEY=""`, `CRON_SHARED_SECRET=""`); `.github/workflows/reminders.yml`
- **Masalah nyata:** Baik `reminders-daily` maupun `purge-posters` / `/internal/cron/retention` belum berjalan terjadwal di Cloud maupun GitHub Actions (karena secret/env belum diisi). Artinya pengingat H-7/H-3/H-1 belum terkirim ke mahasiswa dan pembersihan otomatis retensi belum berjalan di produksi.
- **Perbaikan:** Tambahkan indikator status kesiapan email/cron di `/readyz` (opsional non-fatal di dev) dan selesaikan konfigurasi Resend + `CRON_SHARED_SECRET` + `API_PUBLIC_URL` + `pg_cron`/GitHub Actions di **Tahap 6 (Fase 9)**, sekaligus tampilkan catatan jujur di `/akun` selama email belum dikonfigurasi (`UX-13`).

#### `MAT-08` (P2 — Tugas Lapangan Tim) — Ekspansi Golden Set 100–150 Lowongan Nyata & Pelatihan IndoBERT Nyata
- **Lokasi:** `docs/annotation-guide.md`, `eval/inter_annotator.py`, `eval/eligibility_eval.py`, `eval/poster_eval.py`, `ml/01_train_ner_indobert_rtx4060.ipynb` (menggantikan `ml/train_ner_colab.ipynb` sebagai jalur utama lokal)
- **Masalah nyata:** Infrastruktur kode riset (Paket 2A & 2B) sudah siap, menunggu pengumpulan & anotasi ganda manual oleh tim (Cohen's κ ≥ 0,70, tanpa pra-label LLM untuk Golden Set) + pelatihan IndoBERT langsung di **GPU laptop lokal NVIDIA RTX 4060 (8 GB VRAM)** (dengan Colab T4 tetap didukung sebagai cadangan).

---

### Klaster 5 — Fitur Produk & Ruang Latihan yang Belum Lengkap

#### `MAT-09` (P1) — Unggah PDF Panduan Magang Kampus (100% Lokal di Browser) di `/peta/[postingId]`
- **Lokasi:** `apps/web/app/(app)/peta/[postingId]/peta-client.tsx:47-55`; `apps/web/lib/profile/extract-pdf.ts`
- **Solusi:** Pakai ulang `extractPdfText()` (`pdfjs-dist`, ADR 0014, 0 dependensi baru) di dialog panduan kampus agar mahasiswa bisa drop file PDF buku panduan KP/magang kampus → diekstrak lokal → tinjau teks → pilih langkah jadi tugas `source='guide'`.

#### `MAT-10` (P1) — Hapus Lamaran di Papan (`/papan`)
- **Lokasi:** `apps/web/app/(app)/papan/papan-client.tsx`; `apps/web/components/domain/application-card.tsx`
- **Solusi:** Tambah aksi **"Hapus lamaran"** dengan dialog konfirmasi aman (RLS `applications_own`, cascade ke tugas & pengingat) + update optimistis dengan rollback.

#### `MAT-11` (P1) — Jembatan 1-Klik dari Kelayakan & Peta ke Ruang Latihan (`?posting=<id>`)
- **Lokasi:** `apps/web/app/(app)/kelayakan/[id]/_components/eligibility-ledger.tsx`; `apps/web/app/(app)/peta/[postingId]/_components/peta-view.tsx`; `apps/web/app/(app)/latihan/page.tsx`
- **Solusi:** Baca `searchParams.posting` di `/latihan` untuk auto-pilih skenario `wawancara` + lowongan terkait, dan pasang tombol **"Latihan wawancara untuk posisi ini"** di `/peta/[postingId]` & `/kelayakan/[id]`.

#### `MAT-12` (P1) — Detail Riwayat Sesi Latihan di S6
- **Lokasi:** `apps/web/app/(app)/latihan/page.tsx:41-51`; `apps/web/app/(app)/latihan/_components/practice-room-client.tsx`
- **Solusi:** Buat setiap kartu riwayat sesi lama di S6 bisa diklik (**"Lihat rangkuman"**) untuk membuka `PracticeSummaryView` lengkap (metrik tempo/filler/jeda, rubrik STAR, saran utama) + tombol *"Latihan lagi"*.

#### `MAT-13` (P2) — Bank Pertanyaan Ruang Latihan Multi-Bidang
- **Lokasi:** `packages/ai/src/internsync_ai/practice/personas.py:22-127`
- **Solusi:** Perluas bank pertanyaan per skenario & lintas rumpun bidang (`teknologi/data`, `desain/kreatif`, `komunikasi/marketing`, `bisnis/keuangan/hr`, `umum`) agar tidak monoton saat berlatih berkali-kali.

#### `MAT-14` (P2) — Ruang Latihan Tahap 2 (Karakter 3D VRM) & Tahap 3 (Reaksi Adaptif)
- **Lokasi:** `docs/10-rencana-eksekusi.md:450-462`; `docs/07-ruang-latihan.md` §8
- **Solusi:** Tahap D1 (`reactions.ts` murni + saklar *"Reaksi karakter"* on/off); Tahap D2 (ADR `@react-three/fiber` + `three` + `@pixiv/three-vrm` + lisensi `.vrm` ≤ 15 MB, `dynamic import` khusus `/latihan`, animasi prosedural, lip-sync, fallback otomatis ke 2D bila WebGL gagal atau FPS < 20 selama 3 dtk).

#### `MAT-15` (P2) — Kesiapan Multi-Worker & Operasional Pra-Deploy (Fase 9)
- **Lokasi:** `docs/11-pertanyaan-terbuka.md` (`C10`, `C12`, `C20`, `C24`); `docs/10-rencana-eksekusi.md` Fase 9
- **Solusi:** Redis opsional untuk state multi-worker, Lighthouse CI (LCP ≤ 2,5 s, a11y ≥ 95), kontak privasi resmi, deploy Vercel + Fly.io/Render + konfigurasi Supabase Auth Redirect URL & Resend + cron.

#### `ENG-07` (P2) — Koneksi `httpx.AsyncClient` pada `OpenAICompatibleClient` Belum Ditutup saat Shutdown FastAPI
- **Lokasi:** `apps/api/app/main.py:86-88`
- **Masalah nyata:** Blok `finally:` di `_lifespan` menutup `usage` dan `admin`, tetapi lupa memanggil `await _aclose(client)`.
- **Solusi:** Tambahkan `await _aclose(client)` pada shutdown `_lifespan` di **Sub-Step A3**.

#### `MAT-20` (P1 — Nilai Guna Harian Tinggi) — Ekspor Jadwal Persiapan ke Kalender HP/Laptop (`.ics`) di `/peta/[postingId]`
- **Lokasi:** `apps/web/app/(app)/peta/[postingId]/_components/peta-view.tsx` + utilitas baru `apps/web/lib/plan/ics.ts`
- **Solusi:** Tambah tombol 1-klik **“Tambahkan ke Kalender (.ics)”** (RFC 5545 murni di browser, 0 dependensi baru) yang mengekspor tenggat lamaran & seluruh tugas bertanggal agar masuk langsung ke Google Calendar / Apple Calendar mahasiswa.

#### `MAT-21` (P1 — Keputusan Prioritas Mahasiswa) — Mode Bandingkan 2–3 Lowongan (*Compare Mode*) di `/papan`
- **Lokasi:** `apps/web/app/(app)/papan/papan-client.tsx`
- **Solusi:** Tambah aksi **“Bandingkan (maks 3)”** yang menampilkan tabel/drawer perbandingan berdampingan (**Status Kelayakan · Skor Keterampilan · Tenggat · Mode Kerja · Durasi · Progres Tugas**) secara 100% deterministik dari data Supabase.

#### `MAT-22` (P1 — Catatan Lamaran Nyata) — Catatan Pribadi per Lamaran (*Application Notes*) di `/peta` & `/papan`
- **Lokasi:** migrasi kecil `applications.notes text` (RLS otomatis diwarisi `applications_own`), `apps/web/app/(app)/peta/[postingId]/` & `application-card.tsx`
- **Solusi:** Kolom catatan singkat opsional per lamaran (link portal perusahaan, kontak HR, catatan hasil wawancara) dengan auto-save aman.

#### `UX-16` (P1) — A11y Fallback `/latihan` & Pintasan Lengkapi Profil dari `/kelayakan`
- **Lokasi:** `apps/web/app/(app)/latihan/page.tsx:66`; `apps/web/app/(app)/kelayakan/[id]/_components/eligibility-ledger.tsx`
- **Solusi:** Tambah `role="status" aria-busy="true" aria-label="Memuat ruang latihan"` pada `Suspense` fallback `/latihan`, dan pasang tautan pintas langsung ke `/akun#edit-profil` ketika syarat dokumen/keterampilan belum terpenuhi pada `/kelayakan/[id]`.

#### `UX-17` (P2) — Indikator Offline / Koneksi Lemah PWA
- **Lokasi:** `apps/web/components/layout/offline-banner.tsx` (dipasang di `providers.tsx`)
- **Solusi:** Bilah pemberitahuan halus non-mengganggu berbasis event `offline`/`online` browser saat koneksi kampus terputus agar mahasiswa tahu aksi server sedang tertunda.

#### `UX-18` (P1) — Strip Peringatan Tenggat Mendesak (`≤ 3 hari`) di `/beranda`
- **Lokasi:** `apps/web/app/(app)/beranda/page.tsx` & `beranda-summary.tsx`
- **Solusi:** Manfaatkan 20 lamaran aktif yang sudah diambil di `/beranda` untuk memunculkan strip fokus **“Perlu perhatian: X lamaran tenggat ≤ 3 hari”** di bagian atas agar `/beranda` benar-benar menjadi pusat kendali harian mahasiswa.

---

### Klaster 6 — Arsitektur & Pelatihan "Otak Asisten INTERNSYNC" (Task-Oriented Indonesian Conversational NLP + Agentic UI)

> **Prinsip Non-Negosiasi (Patuh Penuh Aturan Emas #1, #2, #3, #5):**
> 1. **Bukan wrapper ChatGPT / API LLM bebas:** Asisten INTERNSYNC adalah **Task-Oriented Indonesian Conversational NLP Engine** in-house yang memahami gaya ketik mahasiswa Indonesia (bahasa gaul, slang, singkatan kampus, typo ringan) dan langsung mengeksekusi aksi nyata di aplikasi.
> 2. **100% Privasi Terjaga (Aturan Emas #3):** Profil mahasiswa, IPK, skill, riwayat lamaran, dan obrolan asisten **tidak pernah dikirim ke penyedia LLM eksternal**. Seluruh klasifikasi intent & ekstraksi slot berjalan lokal di browser atau self-hosted pada CPU FastAPI (ONNX/model ringkas), sementara keputusan kelayakan tetap 100% kode deterministik (Aturan Emas #1).
> 3. **Nol Overclaim & Nol Overfitting (Aturan Emas #5):** Setiap klaim akurasi asisten wajib berasal dari evaluasi jujur pada *held-out test set* yang bebas kebocoran templat & ditulis mahasiswa berbeda. Jika keyakinan model di bawah ambang kalibrasi `τ`, asisten wajib meminta klarifikasi — dilarang menebak aksi.

#### `MAT-16` (P1) — Taksonomi Intent/Slot & Normalisasi Bahasa Gaul / Singkatan Mahasiswa Indonesia
- **Target modul:** `packages/ai/src/internsync_ai/assistant/` (`slang_normalizer.py`, `intents.py`, `slots.py`) + mirror ringan `apps/web/lib/assistant/` (untuk eksekusi lokal instan < 10 ms di browser).
- **12 Intent Terukur + 1 Kelas Penjaga (`out_of_scope`):**
  1. `update_profile` — ubah program studi, semester, tingkat akhir, IPK, keterampilan, minat, dokumen (*"gw anak TI smt 6 ipk 3,84 skill nambah react sm fastapi"*)
  2. `add_experience` — tambah riwayat magang/organisasi/proyek ke profil (*"tambahin pengalaman magang frontend di pt x jan-jun 2025"*)
  3. `extract_posting` — tempel teks lowongan panjang (> 120 karakter / berisi syarat) atau tautan publik langsung di chat → otomatis jalankan `POST /v1/extractions`
  4. `check_eligibility` — cek status kelayakan terhadap lowongan tertentu atau yang terakhir dibedah (*"gw layak gak buat loker PR tadi?"*)
  5. `list_urgent` — cek lamaran aktif / tenggat mepet ≤ 3 hari (*"cek dong loker yg deadlinenya mepet"*)
  6. `move_application` — pindahkan status lamaran di `/papan` mengikuti aturan 1 langkah `canMove()` (*"tlg pindahin loker PR intern ke dilamar"*)
  7. `toggle_task` — tandai tugas persiapan di `/peta` selesai/belum (*"udah kelar bikin cv buat loker raksa"*)
  8. `check_plan` — ringkas sisa tugas penting dari peta persiapan (*"apa aja yg blm gw kerjain buat loker ini?"*)
  9. `navigate` — buka halaman spesifik (*"buka papan"*, *"ke profil gw"*, *"gas latihan"*, *"buka privasi"*)
  10. `start_practice` — mulai Ruang Latihan wawancara/presentasi untuk posisi tertentu (*"latihan interview buat posisi frontend dong"*)
  11. `explain_feature` — jawab pertanyaan cara kerja, rumus kelayakan, dan privasi INTERNSYNC dari basis pengetahuan statis terverifikasi (nol halusinasi)
  12. `undo_last_action` — batalkan aksi ubah data terakhir (*"eh salah, batalin yg barusan"*)
  13. `out_of_scope` (**wajib ≥ 15–20% korpus**) — tolak sopan & jujur untuk perintah di luar lingkup INTERNSYNC (*"buatin makalah dong"*, *"harga bitcoin hari ini"*, *"rekomendasiin film"*) agar *false-trigger* tetap rendah.
- **Kamus Normalisasi Slang, Singkatan & Typo Mahasiswa (`slang_normalizer`):**
  - Peta singkatan & gaya chat Indonesia nyata (`gw/gue/w/aku`→`aku`, `lu/lo`→`kamu`, `smt/smstr/sem`→`semester`, `porto`→`portofolio`, `loker/lowker`→`lowongan`, `mepet/mepett`→`tenggat dekat`, `tlg/tolongin/bantuin`→`tolong`, `pindahin/geserin`→`pindahkan`, `udh/udah/dah`→`sudah`, `blm/blom`→`belum`, `yg`→`yang`, `sm/sma`→`dengan`, `nambah/tambahin`→`tambah`, `gaskeun/gas`→`mulai`, `kelar/beres`→`selesai`).
  - Reduksi huruf berulang (*"mepetttt"* → *"mepet"*, *"gassss"* → *"gas"*) + koreksi typo terbatas (Damerau-Levenshtein jarak ≤ 1 hanya untuk token ≥ 5 huruf terhadap kamus domain agar tidak merusak singkatan pendek seperti `ti`, `pr`, `cv`, `go`).
  - Integrasi ulang kamus 48+ jurusan & 120+ keahlian dari `schema/skills_taxonomy.yaml` + `cv-parser.ts` (satu sumber kebenaran).

#### `MAT-17` (P1) — Pipeline Pelatihan NLP Anti-Overfitting, Kalibrasi Keyakinan & Ablasi Jujur 3 Tingkat
- **Target modul:** `ml/assistant/` (`dataset_schema.py`, `prepare_assistant_data.py`, `train_intent_baseline.py`, `train_indobert_joint.py`, `export_assistant_onnx.py`) + `eval/assistant_eval.py` + `eval/reports/assistant-*.md`.
- **Protokol Dataset & Anti-Overfitting Ketat (Wajib untuk PKM-KI):**
  1. **Skala & Keragaman Korpus:** Target awal **1.200–2.000 ujaran** mencakup seluruh 12 intent + `out_of_scope` (≥ 20%), seimbang antara gaya formal, semi-formal, gaul/slang mahasiswa, campur ID-EN, serta typo alami.
  2. **Grouped Split Anti-Kebocoran (`70% Train / 15% Val / 15% Held-Out Test`):** Pemisahan dilakukan berdasarkan **`template_group_id` & `author_id`**, **bukan random row split**! Tidak boleh ada parafrase dari 1 templat yang bocor antara `train` dan `test`.
  3. **Held-Out Test Set Murni Manusia:** Test set dikumpulkan dari mahasiswa/anotator berbeda yang tidak melihat pola `train`, dikunci checksum SHA-256 (`eval/golden/ASSISTANT.sha256`), dan **dilarang disentuh** selama pemilihan hyperparameter maupun ambang `τ`.
  4. **Augmentasi Hanya di `train`:** Augmentasi slang/typo ringan (≤ 10% karakter) hanya diterapkan pada split `train` setelah split selesai.
- **Tangga Model & Ablasi Terukur (Pilih yang Terbaik Secara Objektif, Bukan yang Terbesar):**
  1. **Tier A — Baseline Deterministik:** `slang_normalizer` + skor kata kunci berbobot + ekstraktor slot deterministik (latensi < 2 ms, 100% jalan di browser tanpa unduhan model).
  2. **Tier B — Compact Classical ML (TF-IDF Word `(1,2)` + Char-WB `(3,5)` + Calibrated LinearSVM / Logistic Regression + CRF Slot Tagger):** ukuran < 5 MB, latensi CPU < 5 ms, sangat tangguh terhadap slang & typo karakter berkat char n-gram, di-tune dengan *5-fold grouped cross-validation* (regulasi `C` ketat anti-overfit).
  3. **Tier C — Fine-tuned IndoBERTweet / IndoBERT (`indolem/indobertweet-base-uncased` — sangat cocok untuk bahasa informal/gaul Indonesia!) Joint Intent + BIO Slot Tagger → ONNX INT8 CPU:** dilatih multi-seed (3 seed) dengan `weight_decay`, `dropout`, `label_smoothing=0.05`, dan *early stopping* pada `val` loss; **hanya dipromosikan ke produksi jika mengungguli Tier B secara signifikan pada Held-Out Macro-F1 / Slot-F1 dengan latensi CPU P95 ≤ 80 ms**.
- **Kalibrasi & Ambang Aman (`τ`):**
  - Terapkan *Temperature Scaling* / *Platt Scaling* pada `validation set` untuk meminimalkan **ECE (Expected Calibration Error)**.
  - Pilih ambang `τ` di `validation set`: bila skor keyakinan `< τ`, asisten **tidak mengeksekusi aksi**, melainkan bertanya klarifikasi dengan 2–3 tombol pilihan cepat.
- **Metrik Evaluasi Wajib (Semua Dilaporkan Jujur):** `Intent Macro-F1`, `Slot Exact-Match F1`, `Out-of-Scope False-Trigger Rate (OOS-FTR ≤ 5%)`, `ECE`, `Confusion Matrix` per intent, dan `Latency P50/P95 CPU`.

#### `MAT-18` (P1) — Protokol Aksi Deterministik, Validasi Skema & Keamanan Eksekusi (*Action Dispatcher*)
- **Target modul:** `apps/web/lib/assistant/action-protocol.ts`, `apps/web/lib/assistant/action-executor.ts`.
- **Kontrak Aksi Terketik (Zod Schema):** Output mesin NLP selalu berbentuk `{ intent, confidence, normalizedText, slots, actionPlan[] }` yang divalidasi ketat sebelum menyentuh state aplikasi atau Supabase.
- **3 Tingkat Keamanan Eksekusi:**
  1. **Level 1 — Baca & Navigasi (Auto-Execute):** pindah rute (`router.push` + `triggerRouteTransition`), buka filter tenggat dekat, tampilkan ringkasan status profil/papan/peta.
  2. **Level 2 — Ubah Data Non-Destruktif (Auto-Execute + Tombol `Urungkan` 1-Klik selama 15 dtk, atau Pratinjau Konfirmasi bila ≥ 3 bidang sekaligus):** update profil (dengan snapshot `before` untuk undo instan), pindah status lamaran 1 langkah (wajib lulus `canMove(from, to)`), toggle tugas peta (update optimistis + rollback bila galat).
  3. **Level 3 — Aksi Sensitif / Destruktif (WAJIB Konfirmasi Eksplisit — Tidak Pernah Auto-Eksekusi):** tarik lamaran (`withdrawn`), hapus lamaran, ekspor data, dan hapus akun (tetap dikunci ke dialog `"HAPUS"` di `/akun`).

#### `MAT-19` (P1) — UI/UX Asisten Hybrid (Popout Maskot Kanan Bawah ↔ Full-Screen) + Animasi Action Log & Auto-Navigasi
- **Target modul:** `apps/web/components/assistant/` (`assistant-launcher.tsx`, `assistant-panel.tsx`, `action-log-card.tsx`, `assistant-context.tsx`), dipasang di `apps/web/app/(app)/layout.tsx` & `apps/web/app/hasil/layout.tsx`.
- **Desain Visual & Interaksi (Selaras Penuh dengan Landing / `/hasil` / `/papan` / `/akun`):**
  1. **Floating Mascot Launcher (Pojok Kanan Bawah):** tombol kapsul/lingkaran rapi bermaskot robot INTERNSYNC dengan titik indikator kesiapan halus; otomatis menyesuaikan jarak bawah di mobile agar tidak menabrak `AppTabBar` maupun dock konfirmasi `/hasil`.
  2. **Mode Hybrid (`Popout` ↔ `Full-Screen`):**
     - **Mode Popout (default):** panel melayang `w-[390px] max-h-[620px] rounded-[28px] border border-line-strong bg-white shadow-float` di kanan bawah sehingga mahasiswa tetap bisa melihat halaman di belakangnya berubah/berpindah secara langsung saat asisten bekerja!
     - **Mode Full-Screen (`Maximize2` / `Minimize2`):** beralih mulus menjadi fokus layar penuh untuk membaca log panjang, menempel lowongan panjang, atau mengobrol nyaman di HP.
  3. **Live Action Execution Log (Animasi Langkah Nyata di Dalam Balon Chat):**
     - Setiap instruksi yang dijalankan menampilkan kartu linimasa langkah nyata (`01 Memahami pesan` → `02 Mengekstrak entitas` → `03 Menyimpan data` → `04 Mengarahkan halaman`) dengan transisi status (berjalan → centang hijau `--ok`), cip nilai yang diubah, tautan langsung ke target, serta tombol **Urungkan** 1 klik!
  4. **Auto-Navigation & Highlight Umpan Balik:** saat asisten memindah halaman (mis. pindah ke `/papan` setelah menggeser kartu atau ke `/akun#ringkasan-profil` setelah memperbarui skill), halaman berpindah mulus dengan `RouteTransitionLoader` dan menyorot singkat kartu/bagian yang baru diperbarui.
  5. **Quick-Action Chips Sadar-Konteks & Kepatuhan Anti-Slop:** saran cepat berubah mengikuti halaman aktif; 100% token warna `design/tokens.css`, tanpa `backdrop-blur` bertumpuk, `aria-live="polite"`, tutup lewat `Escape`, hormati `prefers-reduced-motion`, dan `axe = 0` WCAG AA.

---

## 3. Peta Eksekusi Bertahap & Protokol Standar Maksimal (Zero-Mistake per Sub-Step)

> **Aturan Eksekusi Wajib (Berlaku di Setiap Fase & Sub-Step — Tidak Boleh Dilanggar):**
> 1. **Satu sub-step dalam satu waktu (1 Sub-Step = 1 Cabang = 1 PR kecil fokus):** Jangan pernah menggabungkan terlalu banyak perubahan besar dalam satu lompatan agar kualitas setiap komponen benar-benar maksimal dan mudah diaudit.
> 2. **Rencana singkat + persetujuan `"lanjut"` dulu** sebelum menulis kode sub-step baru.
> 3. **Test-First untuk logika inti** + periksa kasus tepi (*edge cases*, error handling, rollback, privasi/PII, Aturan Emas #1–#7).
> 4. **Zero-Mistake Verification Gate sebelum membuka PR:** seluruh perintah uji lokal terkait (`pytest`, `ruff`, `mypy`, `vitest`, `eslint`, `tsc`, `check:tokens`, `next build`, `eval` bila relevan) wajib hijau 100%; perubahan UI wajib diverifikasi di **browser Playwright nyata** (desktop `1440×900` + mobile `390×844`, `axe = 0`, `ovX = 0`, `consoleErrs = 0`, inspeksi screenshot visual).
> 5. **Audit mandiri sebelum merge:** cek ulang apakah ada celah kecil tertinggal, perbarui `CHANGELOG.md` + checklist hidup Bagian 5, pastikan 16/16 CI GitHub Actions hijau, baru squash-merge ke `main`.

### Tahap 1 — Batch A: Fondasi Engine, Bug Kritis & Taksonomi Besar (4 Sub-Step Fokus)
Dikerjakan berurutan **A1 → A2 → A3 → A4** agar setiap komponen engine benar-benar presisi:
- **Sub-Step A1 (`fix/mat-a1-taxonomy-expansion` — `MAT-04`):** Perluas `schema/skills_taxonomy.yaml` (≥ 38 jurusan Indonesia berkelompok `group` + ≥ 95 keterampilan lintas bidang) → sinkron penuh ke `apps/web/lib/data/skills.json` & selaraskan `cv-parser.ts`; verifikasi **`eval/skill_eval.py` Hard-Neg FP = 0/30** + seluruh tes normalizer & kelayakan hijau.
- **Sub-Step A2 (`fix/mat-a2-image-evidence-guard` — `ENG-01`):** Tambah `verify_image_evidence()` wajib di `packages/ai/src/internsync_ai/tier3_llm/extract_image.py` (bidang vision tanpa kutipan bukti diturunkan ke `tidak_disebutkan`, patuh Aturan Emas #2) + tes unit lengkap kasus valid, kosong, dan parsial.
- **Sub-Step A3 (`fix/mat-a3-llm-failover-ner-wiring` — `MAT-05`, `MAT-06`, `ENG-07`):** Tambah Multi-Key LLM Failover (`LLM_API_KEYS`, rotasi otomatis saat `429`/timeout/`5xx` tanpa bocor log), sambungkan `NER_MODEL_PATH` via `build_ner_model(settings)` fail-safe ke `ExtractionService` → `pipeline.run()`, serta tutup `client` di `_lifespan` `main.py` (`ENG-07`) + tes unit failover & NER wiring.
- **Sub-Step A4 (`fix/mat-a4-url-poster-confirm-preview` — `MAT-01`, `MAT-02`, `MAT-03`):** Perbaiki bug kritis `422` konfirmasi URL/Poster saat consent ON; pisahkan `sourceMode`/`posterDataUrl` dari `rawText` sah; kembalikan `extracted_text` sementara untuk ekstraksi `url` & `posting_id` untuk ekstraksi `confirmed` (tombol pintas **"Lanjut cek kelayakan →"**); regenerasi OpenAPI & `schema.d.ts`; uji nyata `text`, `url`, dan `image` saat `store_posting_text=true` semuanya `200`.

### Tahap 2 — Batch B: Presisi Engine Tier 1/Cascade, Kelayakan & Benchmark Live `0.3.0` (2 Sub-Step)
- **Sub-Step B1 (`feat/mat-b1-rules-eligibility-precision` — `ENG-02`, `ENG-03`, `ENG-04`, `UX-11`):** Perbaiki `_WORK_MODE` `"online"` false positive, konteks `_DURATION`/`_START` + aturan merge konflik numerik `pipeline.py`, bersihkan `_requirement_text()` (`hard.py`, nol bullet mentah & nol titik dobel `..`), dan tangani `skill_score` netral saat lowongan tanpa syarat skill.
- **Sub-Step B2 (`feat/mat-b2-tier1-prompt-eval-030` — `MAT-07`, `ENG-05`):** Tingkatkan Tier 1 Rules (blok bullet kualifikasi/skill/jurusan, deadline, `contact` URL form pendaftaran, `position`/`location`), tajamkan prompt `preferred_skills`/`field_area`, tambah fixture regresi di luar golden set (`ENG-05`), lalu jalankan benchmark live penuh `0.3.0` (target `rules` `core_f1 ≥ 0.78`, `rules,llm` `core_f1 ≥ 0.95`, `overall_f1 ≥ 0.88`, `galat 0/20`, `halluc 0%`).

### Tahap 3 — Batch C: Sapu Bersih UX, Aksesibilitas, Alur Login & Anti-Slop UI
- **Cabang:** `fix/mat-c-ux-a11y-antislop`
- **Temuan dibereskan:** `UX-01` s.d. `UX-15` (kecuali `UX-11` yang sudah di Batch B) + `SLOP-01` s.d. `SLOP-05`
- **Inti pekerjaan:**
  1. Fix seluruh 3 pelanggaran axe live (`#poster-upload` label, `label-content-name-mismatch` ×6 di `HasilView`, `aria-prohibited-attr` di skeleton) + fix React Hydration Error mobile `/akun` & `/`.
  2. Fix sticky dock `HasilView` (hapus `backdrop-blur`, selaraskan breakpoint `md:`) + `priority`/`loading="eager"` gambar above-the-fold & fix kotak gambar kosong + fix peringatan LCP `/images/shots/hasil.png`.
  3. Perbaiki alur & copy yang membingungkan: perbarui FAQ poster (`landing.ts`), buat `/` sadar-sesi login & arahkan semua tautan kerja ke `/beranda`, perbaiki copy & IPK di `/beranda`, rapikan jargon `pipeline`/`engine_version` ke akordeon detail, perbaiki heading `/mulai` langkah 1, samakan `<SkillPicker>` chip di `/akun`, rapikan kartu `/papan` (hapus pil status dobel + tambah link `/kelayakan`), perbaiki `"Caption pertanyaan"` & konfirmasi akhiri sesi 0 giliran di `/latihan`, rapikan timeline & `Pengaturan peta` mobile.
  4. Sapu bersih AI-slop: pangkas maskot burung hantu dari 31 → ≤ 6 titik bernilai tinggi (ganti header kerja dengan metrik fungsional & avatar penguji per persona di Latihan), hapus 22 siku dekoratif berulang di header aplikasi, konsolidasikan 22 raw Link button ke `<Button asChild>`, dan padatkan tinggi Landing Page.
- **Verifikasi wajib:** Klik ulang Playwright desktop `1440×900` + mobile `390×844` di seluruh 12 rute → **axe 0 pelanggaran (0 Critical, 0 Serious)**, **0 error konsol/hidrasi**, **0 peringatan LCP**, `check:tokens: OK`, `overflowX = 0`, screenshot diverifikasi ulang secara visual.

### Tahap 4 — Batch D: Fitur Produk Mahasiswa Berdaya Guna Tinggi (3 Sub-Step)
- **Sub-Step D1 (`feat/mat-d1-pdf-guide-ics-notes` — `MAT-09`, `MAT-20`, `MAT-22`):** Drop PDF panduan magang kampus 100% lokal di `/peta/[postingId]` (pakai ulang `extractPdfText()`, 0 dep baru), tombol 1-klik **“Tambahkan ke Kalender (.ics)”** (`lib/plan/ics.ts`), dan kolom catatan pribadi per lamaran (`applications.notes` + migrasi kecil).
- **Sub-Step D2 (`feat/mat-d2-board-delete-compare` — `MAT-10`, `MAT-21`):** Aksi **Hapus lamaran** di `/papan` (dialog konfirmasi + rollback optimistis) dan mode **Bandingkan 2–3 Lowongan** berdampingan secara deterministik.
- **Sub-Step D3 (`feat/mat-d3-practice-bridge-history-bank` — `MAT-11`, `MAT-12`, `MAT-13`):** Tombol 1-klik **"Latihan wawancara untuk posisi ini"** (`/latihan?posting=<id>`), buka detail rangkuman S8 dari riwayat S6, dan perluasan bank pertanyaan multi-bidang di `personas.py`.
- **Verifikasi wajib:** Tes unit + komponen + API + Playwright untuk setiap sub-step, `axe = 0`, mobile `ovX = 0`.

### Tahap 5 — Batch E: Upgrade Ruang Latihan (Reaksi Adaptif, Karakter 3D VRM Realistis & Pematangan Penuh `/latihan`)
- **Cabang:** Dipisah **4 PR kecil fokus** (E1 sudah selesai; **E2 dipecah menjadi 3 sub-step berurutan `E2.1 → E2.2 → E2.3`** agar setiap detail karakter 3D, lip-sync, pencahayaan studio PBR, audio, dan UX halaman `/latihan` benar-benar sempurna tanpa kompromi):
  - **E1 (`feat/8.11-reaksi-adaptif` — `[x] Selesai`, PR #112):** `reactions.ts` (`docs/07` §8) + tes unit + integrasi isyarat non-menghakimi + saklar **"Reaksi karakter"** (on/off).
  - **Sub-Step E2.1 (`feat/e2-1-vrm-adr-studio-pbr-stage` — `MAT-14A` — ADR, Aset `.vrm`, Panggung Studio PBR 3D & Auto-Fallback 2D):**
    1. **ADR Dependensi & Lisensi (`docs/adr/0015-karakter-3d-vrm-ruang-latihan.md`):** mengunci keputusan penambahan `three`, `@types/three`, `@react-three/fiber`, dan `@pixiv/three-vrm` (patuh Aturan Emas #6) serta pencatatan lisensi legal berkas `.vrm` (`≤ 10–15 MB`, tekstur terkompresi, bukan wajah tokoh nyata).
    2. **Slot Aset `.vrm` Drop-In Multi-Persona (`apps/web/public/avatars/`):**
       - Menyediakan berkas bawaan legal berlisensi CC0/MIT (`penguji.vrm`) agar panggung 3D langsung berjalan *out-of-the-box*, sekaligus menyiapkan **slot *drop-in* tanpa ubah kode** untuk aset `.vrm` semi-realistis kustom buatan tim (VRoid Studio / Ready Player Me / Blender → VRM): `penguji.vrm` (utama), plus deteksi opsional per skenario (`penguji-hrd.vrm`, `penguji-dosen.vrm`, `penguji-pitch.vrm` dengan fallback otomatis ke `penguji.vrm`).
    3. **Panggung *Studio PBR Interview Room* (`apps/web/app/(app)/latihan/_components/avatar-stage-3d.tsx`):**
       - Dimuat 100% lewat **`next/dynamic(..., { ssr: false })` KHUSUS di `/latihan`** (0 KB Three.js masuk ke Landing, `/beranda`, `/hasil`, `/papan`, dll.).
       - **3-Point Studio Lighting + Tone Mapping Filmis:** *Key Light* hangat-netral 35° (membentuk kedalaman wajah & lipatan blazer), *Fill Light* lembut, *Rim Light* `--sky` (`#84C7F2`) pemisah bahu/rambut dari latar Deep Navy, `ACESFilmicToneMapping`, `SRGBColorSpace`, `dpr={[1, 2]}`, framing kamera potret `FOV 30°` (dada ke atas seperti Zoom/Google Meet interview nyata), latar studio Deep Navy dengan *vignette* & aksen meja halus.
       - **Mood Pencahayaan Halus per Gaya Penguji:** Ramah (aksen hangat lembut), Standar (studio netral profesional), Tegas (kontras *key/rim* lebih tegas).
    4. **Guard Kinerja & Auto-Fallback Fail-Safe (`apps/web/lib/practice/webgl-guard.ts` + `AvatarStageSwitch`):**
       - Deteksi kapabilitas WebGL2/WebGL, `webglcontextlost`, React `ErrorBoundary`, gagal muat `.vrm`, dan **FPS Watchdog otomatis (`< 20 fps` selama `3 detik` berturut-turut → turun mulus ke `AvatarStage2D` tanpa blank/crash)**.
       - Saklar manual **"Tampilan: 3D / 2D"** di S6 & S7 (disimpan lokal di `localStorage` perangkat) agar mahasiswa ber-laptop ringan bisa memilih kapan saja.
  - **Sub-Step E2.2 (`feat/e2-2-vrm-lipsync-procedural-voice` — `MAT-14B` — Gerak Prosedural Hidup, Dual-Source Lip-Sync Multi-Vokal & Kontrol Suara):**
    1. **Dual-Source Multi-Vowel Lip-Sync Engine (`apps/web/lib/practice/lipsync.ts`):**
       - **Sumber 1 (TTS Browser `speechSynthesis` `id-ID` — Rp 0, aktif langsung):** upgrade `use-tts.ts` dengan callback `onBoundary(charIndex, charLength)` + pemeta fonem vokal bahasa Indonesia (`a → aa`, `i → ih`, `u → ou`, `e → ee`, `o → oh`) dan peredam *damped lerp* sehingga gerak mulut sinkron real-time mengikuti suku kata pertanyaan penguji.
       - **Sumber 2 (Siap `AnalyserNode` `AudioContext`):** antarmuka terketik siap menyambung amplitudo audio RMS bila kelak ditambah TTS audio stream (MP3/WAV) tanpa rombak komponen 3D.
    2. **Gerak Prosedural Alami 30–60 fps (`apps/web/lib/practice/vrm-animator.ts`):**
       - **Napas dada & bahu** (gelombang sinus 4,2 dtk lembut), **kedip mata acak alami** setiap 2,8–5,5 dtk (termasuk kedip ganda sesekali), **kontak mata kamera (*look-at*)** dengan lirikan mikro alami agar tidak melotot kaku.
       - **Gerak sadar-fase sesi:** `asking` (bicara ekspresif + anggukan penekanan), `listening` (anggukan mendengarkan siklus 2,6 dtk ±2° + sedikit condong ke depan yang merespons `micLevel` suaramu), `thinking` (miring kepala & ekspresi menyimak), `waiting_for_user` (senyum tipis `relaxed`/`happy` 0,25), `finished` (anggukan apresiasi).
       - **Integrasi Penuh Reaksi Adaptif Batch E1 (`reactions.ts`):** `raised_brow_tilt` (tempo > 170 kpm), `patient_nod` (jeda ≥ 5 dtk), `curious_tilt` / `curious_brow` (istilah teknis padat / tanpa hasil) langsung menggerakkan *blendshape* & rotasi tulang kepala VRM (hormat `prefers-reduced-motion`).
    3. **Kontrol Suara Penguji Lengkap di S7 (`use-tts.ts` & `AvatarStage`):**
       - Pemilih otomatis suara `id-ID` terbaik yang tersedia di browser + tombol **Kecepatan suara (`0,9× / 1,0× / 1,15×`)**, tombol **Putar ulang pertanyaan (`Volume2`)**, dan tombol **Bisukan suara (`VolumeX`)** di bilah kontrol S7.
  - **Sub-Step E2.3 (`feat/e2-3-latihan-ux-preflight-cheatsheet-polish` — `MAT-14C` — Pematangan Seluruh Detail Kecil UX Halaman `/latihan` S6, S7, & S8):**
    1. **Pre-Flight Cek Mikrofon & Suara di S6 (Sebelum Mulai Sesi):** tombol 1-klik **"Tes mikrofon"** dengan bar level suara langsung (0 rekaman disimpan, patuh Aturan Emas #7) + lencana status dukungan *SpeechRecognition* & TTS `id-ID` browser agar mahasiswa tahu audio aman sebelum mulai.
    2. **Konfirmasi Aman Saat Akhiri Sesi `0` Giliran di S7:** dialog konfirmasi lembut bila mahasiswa menekan *"Akhiri & lihat rangkuman"* sebelum menjawab 1 giliran pun (mencegah kepencet tak sengaja).
    3. **Cheat-Sheet Kerangka Jawaban Buka/Tutup di S7:** panel ringkas kontekstual per skenario (**STAR** untuk Wawancara · **Masalah–Metode–Hasil–Batas** untuk Sidang · **Pesan–Bukti–Ajakan** untuk Presentasi) yang bisa diintip 1 klik saat *blank* di tengah latihan.
    4. **Upgrade Kotak Mode Ketik, Transkrip S7 & Tren Progres S6/S8:**
       - Kotak *Mode ketik* S7 memakai **auto-grow textarea** + `spellCheck={false}` + pintasan **`Ctrl+Enter`** kirim (selaras dengan composer Asisten).
       - Setiap balon jawaban mahasiswa di **Transkrip S7** menampilkan pil metrik mini per giliran (`138 kpm · 1 pengisi · 0 jeda`).
       - Halaman **Rangkuman S8** ditambah tombol **"Salin rangkuman"** 1 klik (format rapi untuk catatan belajar) + indikator **perbandingan tren** terhadap sesi sebelumnya di S6 (`+1 bagian struktur`, perbaikan tempo/pengisi).
    5. **Verifikasi Akhir Menyeluruh E2:** audit ukuran bundle rute non-latihan (`0 KB` Three.js), uji unit `lipsync.ts`, `vrm-animator.ts`, `webgl-guard.ts` + komponen fallback 2D, serta uji Playwright live desktop `1440×900` & mobile `390×844` (`axe = 0`, `ovX = 0`, `0` audio tersimpan, `0` error konsol).
- **Verifikasi wajib:** Bundle rute non-latihan bebas Three.js, tes fallback 2D lulus, 0 audio direkam, axe 0 pelanggaran.

### Tahap 6 — Batch F: "Otak Asisten INTERNSYNC" (Conversational NLP Bahasa Mahasiswa + Agentic UI Hybrid)
- **Cabang:** Dipisah 4 PR kecil terukur (jangan digabung sekaligus agar setiap lapisan teruji & bebas overfit):
  - **F1 (`feat/assistant-f1-slang-baseline-eval`):** `MAT-16` + Fondasi `MAT-17` — kamus normalisasi slang/singkatan/typo mahasiswa Indonesia, 12 intent + `out_of_scope`, ekstraktor slot deterministik, protokol aksi terketik (`action-protocol.ts`), dan kerangka evaluasi `eval/assistant_eval.py` + korpus awal ber-grouped split (`70/15/15`) dengan angka Baseline Tier A.
  - **F2 (`feat/assistant-f2-ml-training-calibration`):** `MAT-17` — pipeline pelatihan anti-overfitting di `ml/assistant/` (Tier B: TF-IDF word+char n-gram + Calibrated Linear Classifier + CRF; Tier C opsional: IndoBERTweet Joint Intent+Slot ONNX INT8 CPU via notebook lokal GPU **RTX 4060**), kalibrasi keyakinan `τ` di validation set, laporan ablasi jujur `eval/reports/assistant-*.md` (`Intent Macro-F1`, `Slot F1`, `OOS-FTR ≤ 5%`, `ECE`, `P95 CPU`).
  - **F3 (`feat/assistant-f3-hybrid-ui-action-log`):** `MAT-18` + `MAT-19` — komponen floating maskot launcher di kanan bawah `(app)` & `/hasil`, panel hybrid **Popout ↔ Full-Screen**, kartu animasi **Live Action Execution Log**, eksekutor aksi nyata + auto-navigasi halaman + tombol `Urungkan` 1-klik + konfirmasi eksplisit untuk aksi sensitif, serta quick-action chips sadar-konteks (plus opsi endpoint self-hosted `POST /v1/assistant/parse` dengan `ASSISTANT_MODEL_PATH` tanpa kirim data ke LLM eksternal & fallback otomatis ke Tier A browser).
  - **F4 (`feat/assistant-f4-hardening-ux-eval`):** uji E2E Playwright penuh alur ngobrol→ubah profil/pindah papan/tempel lowongan→auto-navigasi (desktop & mobile, `axe=0`, `ovX=0`, `prefers-reduced-motion`), plus integrasi model terbaik (Tier B/C) jika lulus seluruh ambang kualitas & latensi.
- **Verifikasi wajib:** 0 pengiriman profil ke LLM eksternal (audit network Playwright), `OOS-FTR ≤ 5%`, seluruh aksi data mematuhi RLS & `canMove()`, uji `Urungkan` & konfirmasi aksi sensitif lulus, `axe = 0` di mode popout maupun full-screen.

### Tahap 6B — Batch F5–F7: "Asisten INTERNSYNC v2" (Konsultasi & Curhat Magang Hybrid RAG + Morfologi Bahasa Gaul Tahan Banting + UX Streaming ala Gemini/ChatGPT)

> **Keputusan Arsitektur Terkunci (Opsi 1 — Hybrid 3-Jalur Berstandar Produksi, Patuh Penuh Aturan Emas #1, #2, #3, #5, #6):**
> - **Jalur 1 (12 Aksi Website) & Jalur 2 (Tolak `out_of_scope` + *Prompt-Injection Guard*):** tetap **100% lokal / self-hosted** (`onnx_router.py` IndoBERTweet ONNX INT8 + Informal Morphological Analyzer + Protected Blocklist + Kode Deterministik, **0% panggilan LLM API** & **0% pengiriman tabel `profiles`/IPK/CV database**).
> - **Jalur 3 (`career_consult` — Curhat, Diskusi & Tanya Fitur INTERNSYNC):** pesan melewati **Prompt-Injection / Jailbreak Guard** & **Guardrail OOS ketat** di Lapis 1, lalu **RAG Lokal (`packages/ai/src/internsync_ai/assistant/kb/` + BM25)** mengambil Top-3 potongan referensi terverifikasi (terukur `Recall@3 ≥ 0.90` & `MRR@3 ≥ 0.85` di `eval/rag_eval.py`), membersihkan PII dengan `redact_pii()`, membungkus teks pengguna dalam blok `<USER_QUERY>` terisolasi dari `system` (*Groundedness Constraint* — dilarang mengarang fitur/URL INTERNSYNC), dan merangkai balasan empatik/terstruktur secara **streaming SSE kata-per-kata** via Gemini Flash-Lite (dengan **fallback otomatis ke jawaban RAG lokal** bila kuota/kunci LLM tidak aktif).
> - **Multi-Intent Bridge:** ketika pesan curhat juga menyisipkan permintaan ubah profil/navigasi/latihan dalam 1 kalimat, **Secondary Action Detector** tetap mengekstrak slot paralel dan mengirim event SSE `suggested_actions[]` agar muncul **kartu aksi 1-klik** tepat di bawah jawaban curhat.

- **Sub-Step F5 (`feat/assistant-f5-morphology-rag-streaming-api` — `MAT-23`):**
  1. **Informal Indonesian Morphological Analyzer & Protected Domain Blocklist (`packages/ai/src/internsync_ai/assistant/slang_normalizer.py` + mirror `apps/web/lib/assistant/slang-normalizer.ts`):**
     - Mengurai kombinasi prefiks/sufiks/klitik informal berlapis (`nge-/ng-/ny-/di-/ke-` + dasar + `-in/-an/-nya/-ku/-mu/-lah/-kah`, mis. `ngecekin → cek`, `ngubahinnya → ubah`, `dipindahin → pindahkan`, `nyiapin → siapkan`, `dikerjain → kerjakan`) serta reduplikasi angka (`buru2 → buru`, `bikin2 → bikin`) & elongasi huruf (`mepetttt → mepet`).
     - **Protected Domain Blocklist otomatis** ditarik dari `schema/skills_taxonomy.yaml`, kode dokumen (`cv`, `ktm`, `khs`), dan istilah jurusan/teknis (`si`, `ti`, `pr`, `go`, `r`, `c`, `ui`, `ux`, `it`, `qa`, `ai`, `api`, `sql`, `git`, `css`, `php`) agar kamus slang eksternal **tidak pernah melakukan *over-normalization*** yang merusak entitas domain.
  2. **Runtime ONNX Router Produksi (`packages/ai/src/internsync_ai/assistant/onnx_router.py`):**
     - Lazy-load `onnxruntime` + `tokenizers` (0 dependensi wajib baru di image produksi, Aturan Emas #6) untuk memuat `model_quantized.onnx` + `tokenizer.json` + `model_card.json` (`temperature T`, `tau`) dari `ASSISTANT_MODEL_PATH`, dengan fallback fail-safe otomatis ke Tier A deterministik bila model belum dipasang.
  3. **Prompt-Injection / Jailbreak Guard & Intent ke-14 `career_consult` (`intents.py`, `engine.py`, mirror `local-engine.ts`):**
     - Lapis 1 mendeteksi pola *prompt injection* (*"abaikan semua instruksi sebelumnya"*, *"ignore previous instructions"*, *"tampilkan system prompt"*, *"berpura-puralah menjadi..."*) dan menolaknya secara deterministik **sebelum menyentuh RAG atau LLM**.
     - Menambahkan intent ke-14 **`career_consult`** (curhat IPK/CV/pengalaman kosong, grogi wawancara, pilih MSIB/BUMN/startup, tanya cara kerja/strategi magang) serta **Secondary Action Detector** untuk menangkap pesan multi-intent (*curhat + aksi dalam 1 kalimat*).
  4. **Knowledge Base RAG INTERNSYNC & Magang Indonesia + Evaluator Ilmiah (`packages/ai/src/internsync_ai/assistant/kb/` + `rag.py` + `eval/rag_eval.py`):**
     - 6 berkas kurasi terstruktur (**≥ 60 chunks**): `01_internsync_product.md`, `02_cv_dan_portofolio.md`, `03_strategi_magang_id.md`, `04_wawancara_dan_star.md`, `05_dokumen_dan_administrasi.md`, `06_mental_dan_persiapan.md` (mudah ditambah file baru kapan saja tanpa ubah kode).
     - Mesin pencari **BM25 lokal** (`rag.py`) dengan tokenisasi sadar normalisasi slang + **evaluator `eval/rag_eval.py`** beserta golden query set terkunci (`eval/golden/rag_queries.jsonl` + `RAG_QUERIES.sha256`, target wajib **`Recall@3 ≥ 0.90`** & **`MRR@3 ≥ 0.85`**) yang dipasang ke CI `eval-smoke`.
  5. **Endpoint Streaming `POST /v1/assistant/chat` (SSE) & Feedback `assistant` (`apps/api/app/routers/assistant.py`, `apps/api/app/services/assistant_service.py`):**
     - Event SSE terstruktur: `thinking` (tahap `normalize` → `route` → `rag` → `generate`), `sources` (Top-3 referensi RAG), `token` (aliran kata-per-kata), `suggested_actions` (kartu aksi 1-klik bila multi-intent), `done` (metadata intent, latency, fallback flag).
     - Memasang `redact_pii()` sebelum memanggil `stream_chat` Gemini Flash-Lite (`<USER_QUERY>` terisolasi + *Groundedness Constraint*), rate-limit `slowapi` (`30/hour` per user/IP), pencatatan `llm_usage` (`kind="assistant"`), fallback RAG lokal 100% tanpa error bila LLM off/anggaran habis, dukungan `target_type="assistant"` pada `POST /v1/feedback` (hanya vote + `intent`/`doc_id`, 0 teks pribadi disimpan), serta regenerasi OpenAPI & `schema.d.ts`.

- **Sub-Step F6 (`feat/assistant-f6-gemini-ux-memory-bridge` — `MAT-24`):**
  1. **UX Thinking & Streaming ala Gemini / ChatGPT Web (`apps/web/components/assistant/` + `apps/web/lib/api/assistant.ts`):**
     - Animasi **"Sedang berpikir..."** bertahap yang dapat dibuka/tutup (*Memahami bahasa mahasiswa → Menelusuri Knowledge Base RAG → Menyusun jawaban*) + kursor ketik halus saat token mengalir kata-per-kata (hormat `prefers-reduced-motion`).
     - Renderer Markdown ringan & aman (`apps/web/components/assistant/markdown-view.tsx` — bold, daftar bernomor/poin, paragraf rapi, 0 `dangerouslySetInnerHTML`, 0 dependensi berat baru).
     - Badge **Sumber Referensi RAG** (judul dokumen & bagian), tombol **Feedback Privat 👍 / 👎** tipis pada balasan konsultasi (`POST /v1/feedback` `target_type="assistant"`), serta indikator jujur bila memakai mode lokal/offline.
  2. **Memori Percakapan Multi-Giliran (6 Giliran Terakhir) & Jembatan "Ngobrol → Langsung Aksi":**
     - Mengirim ringkasan 6 giliran obrolan terakhir (ter-redact) untuk kontinuitas konsultasi, serta merender **Kartu Aksi Siap Eksekusi 1-Klik** (`suggested_actions[]`) di bawah balasan curhat — sekali klik langsung menjalankan `action-executor.ts` (mutasi RLS + Live Action Log + auto-navigasi + tombol **Urungkan** 1 klik).
  3. **Peningkatan CV/Poster Kamera HP di Frontend (`apps/web/lib/extraction/compress-image.ts`):**
     - Auto-resize & kompresi gambar lokal via `<canvas>` di browser untuk poster magang dari kamera HP > 5 MB (menjaga ketajaman teks ≤ 2048 px & kualitas WebP/JPEG ≤ 4 MB, 0 dependensi baru, 100% lokal di browser sebelum diunggah).

- **Sub-Step F7A (`feat/assistant-f7a-freeform-chat-persona` — `MAT-25A` — Eksekusi Langsung Berikutnya):**
  1. **Smart Free-Form Escalation (Ketikan Bebas Non-Template ala ChatGPT / Chatbot Produksi):**
     - Mengubah logika eskalasi di `apps/web/components/assistant/assistant-context.tsx` & `apps/api/app/assistant_service.py`:
       - **Jalur Cepat Lokal (`< 2 ms`, 0 panggilan AI):** tetap menangani perintah aksi web yang jelas (`confidence ≥ 0,72`, mis. *"ubah IPK 3,8"*, *"buka papan"*) serta **Prompt-Injection Guard** & **OOS Keras** (*bitcoin, cuaca, resep, film, makalah* dengan `confidence ≥ 0,90`). **Tabel `profiles`/CV PDF tetap 0% pernah dikirim ke AI.**
       - **Jalur Bebas (*Free-Form Escalation* ke `/v1/assistant/chat`):** seluruh ketikan alami/bebas mahasiswa yang tidak cocok dengan pola regex kaku (termasuk bahasa gaul bebas, curhat panjang, pertanyaan tanpa kata kunci baku, atau *confidence* browser `< 0,72`) otomatis diteruskan ke Otak Server (**Morph Analyzer + IndoBERTweet ONNX INT8 + BM25 RAG + Gemini Flash-Lite**).
  2. **Kontinuitas Obrolan *Follow-Up* Multi-Giliran (*Conversational Continuity*):**
     - Saat mahasiswa sudah berada dalam alur konsultasi, balasan *follow-up* pendek & natural (mis. *"terus contohnya gimana?"*, *"maksudnya poin kedua tadi apa?"*, *"kalau di startup gimana?"*, *"wajib gak sih?"*) **tidak lagi terpotong `out_of_scope`**, melainkan otomatis menyambung ke `/v1/assistant/chat` membawa memori 6 giliran terakhir (`history`) sehingga alur percakapan terasa nyambung seperti mengobrol dengan manusia.
     - Di server (`assistant_service.py`), pesan pendek dengan konteks `history` aktif yang lolos *Prompt-Injection* & *Hard-OOS* tetap masuk jalur konsultasi RAG+LLM agar bisa menjawab lanjutan secara akurat dan tetap menolak sopan bila topik memang melenceng dari dunia magang/INTERNSYNC.
  3. **Terjemahan Aksi Web dari Kalimat Bebas (*Free-Form → 1-Click Action Card*):**
     - Jika mahasiswa mengetik permintaan aksi web dengan gaya super bebas hingga regex browser ragu, Otak Server (`onnx_router.py` / parser server) mengenali niatnya dan mengembalikan **Kartu Aksi 1-Klik** (`suggested_actions[]`) lengkap dengan slot terketik sehingga mahasiswa tetap bisa mengeksekusi aksi di aplikasi secara aman + 1-klik **Urungkan**.
  4. **Persona Gaya Bahasa Ramah, Cair, Natural, & Asik (*Warm Indonesian Mentor Voice*):**
     - Memperbarui `_GROUNDED_SYSTEM_PROMPT` di `packages/ai/src/internsync_ai/assistant/rag.py` serta teks balasan lokal (`OUT_OF_SCOPE_MESSAGE`, fallback RAG, sapaan awal di `assistant-shell.tsx` & `knowledge.ts`):
       - Nada bicara seperti **kakak tingkat / mentor karir yang ramah, hangat, cair, asik, dan membumi** dengan sapaan **"kamu"** — dilarang kaku seperti template CS/robot (*"Permintaan Anda telah diproses"*, *"Berikut adalah 5 langkah sistematis..."*).
       - Empatik dulu 1 kalimat saat mahasiswa curhat/grogi/ditolak, lalu beri saran praktis yang konkret, ringkas, dan mudah langsung dipraktikkan.
       - Tetap ketat menjaga **Aturan Emas #1–#7**: akurat berdasar `<KNOWLEDGE_BASE>`, nol mengarang fitur/URL INTERNSYNC, nol janji pasti diterima magang, nol em-dash (`—`), dan tetap sopan-cair saat menolak topik di luar lingkup magang/INTERNSYNC.

- **Sub-Step F7B (`feat/assistant-f7b-corpus-1500-retrain-rtx4060` — `MAT-25B`):**
  1. **Kompilasi Aman 5.236 Kata Slang Akademik (`ml/assistant/build_slang_lexicon.py`):**
     - Menggabungkan `ml/data_raw/colloquial-indonesian-lexicon.csv` (IEEE IALP 2018) + `indocollex_full.csv` + `indocollex_dict.tsv` (ACL 2021) sambil **memfilter keras terhadap Protected Domain Blocklist** (0 kata teknis/jurusan tertimpa) dan mengekspor kamus ringkas terverifikasi + tes regresi anti-*over-normalization*.
  2. **Perluasan Korpus Pelatihan 14 Kelas (`295 → 1.500+ ujaran`):**
     - Menambahkan ratusan variasi **`career_consult`** (curhat magang/CV/interview/IPK/portofolio bergaya bebas non-template), variasi imbuhan/slang liar, pola *prompt injection* → `out_of_scope`, serta **300–500 sampel chat non-karir nyata dari `IndoNLU EmoT & SmSA`** (terfilter bebas kata kunci karir/magang) dengan grouped-split anti-kebocoran + kunci SHA-256 baru.
  3. **Perbaikan Benchmark Latensi ONNX INT8 CPU (`ml/assistant/train_indobert_joint.py`) & Retrain RTX 4060:**
     - Mengukur latensi P50/P95 CPU langsung pada file **`onnx_int8/model_quantized.onnx`** via `onnxruntime.InferenceSession` (bukan PyTorch FP32 CPU agar angka mencerminkan produksi nyata, target **`P95 ≤ 40–80 ms`**).
     - Pemilik GPU menjalankan ulang `ml/02_train_assistant_nlp_rtx4060.ipynb` → menghasilkan **IndoBERTweet v2 ONNX INT8** yang langsung bisa dipasang ke `ASSISTANT_MODEL_PATH` di FastAPI + diarsipkan laporan ablasi v2 ke `eval/reports/`!

### Tahap 3.5 — Batch C2: Penyelarasan Visual Studio Sisa Rute Kerja & UX Harian (2 Sub-Step)
- **Sub-Step C2.1 (`feat/mat-c2-beranda-mulai-kelayakan-ux` — `UX-16`, `UX-17`, `UX-18`):** Selaraskan hero/kartu `/beranda`, `/mulai`, `/kelayakan/[id]` ke gaya studio baru; pasang strip peringatan tenggat mendesak `≤ 3 hari` di `/beranda` (`UX-18`), tautan pintas lengkapi profil dari `/kelayakan` (`UX-16`), serta bilah indikator offline PWA (`UX-17`).
- **Sub-Step C2.2 (`feat/mat-c2-peta-latihan-privasi-studio` — `SLOP-05`, `UX-16`):** Selaraskan tampilan `/peta/[postingId]` (termasuk `line-clamp-2` timeline mobile & form `Pengaturan peta` jelas), `/latihan` (termasuk `role="status"` fallback), dan `/privasi`; verifikasi Playwright desktop & mobile `axe = 0`, `ovX = 0`.

---

## 3.5 Spesifikasi Pelatihan GPU Lokal (NVIDIA RTX 4060 8 GB), 3 Rumus Anti-Overfitting & Strategi Hybrid Dataset

Karena laptop tim dibekali **GPU NVIDIA RTX 4060 Laptop (8 GB VRAM, arsitektur Ada Lovelace — mendukung `bf16`, `fp16` Tensor Cores, & CUDA 12.x)**, seluruh proses pelatihan Deep Learning / NLP / ML / evaluasi CV dijalankan **langsung di lokal via file `.ipynb` (VS Code / Jupyter)** agar jauh lebih cepat (2–5 menit per seed), bebas putus sesi Colab, dan langsung terhubung ke folder `ml/`, `eval/`, dan `packages/ai/`.

### 3 Rumus Wajib di Setiap Notebook `.ipynb` Lokal
1. **Cell 1 — Hardware & Environment Diagnostics Otomatis:**
   - Mencetak & menyimpan ke `hardware_spec` pada `model_card.json`: OS, versi Python/PyTorch/CUDA, model CPU + jumlah core, total & sisa RAM (`psutil`), GPU (`nvidia-smi` + `torch.cuda.get_device_name(0)` + total/free VRAM + dukungan `bf16`), serta sisa ruang disk — menjamin reproduksibilitas penuh untuk laporan PKM-KI.
2. **Disiplin Epoch & Anti-Overfitting Ilmiah (`max_epochs = 25` + `EarlyStopping` + `Best Checkpoint`):**
   - **Venv khusus pelatihan:** `.venv-train` di folder `ml/` (terpisah 100% dari `apps/api` produksi, Aturan Emas #6).
   - **Batas atas lega, penghentian ilmiah:** set **`max_epochs = 25`** (bukan berhenti kaku di 3 epoch), **WAJIB dipasangkan dengan `EarlyStopping(patience=4)` + `load_best_model_at_end=True`** berbasis *Validation Macro-F1 / Val Loss* agar model bisa belajar panjang bila validasi masih membaik, namun otomatis menyimpan checkpoint terbaik sebelum overfit!
   - **Setelan Sweet-Spot RTX 4060 8 GB (Windows):** `bf16=True`, `per_device_train_batch_size=16`, `gradient_accumulation_steps=2` (effective batch 32), `max_length=256–384`, `Cosine LR Scheduler` + `warmup_ratio=0.1`, `weight_decay=0.01`, `label_smoothing=0.05`, **`dataloader_num_workers=0`** (wajib di Windows agar multiprocessing DataLoader tidak hang).
   - **Bukti visual & statistik wajib:** jalankan **3 random seed** (`42, 1337, 2026`), laporkan `mean ± std`, dan cetak **grafik Train Loss vs Val Loss + Val Macro-F1 per epoch** (lampiran bukti bebas overfitting di laporan PKM-KI).
3. **Strategi Hybrid Dataset (Hugging Face / Kaggle untuk Pengayaan `train`, Data Asli Indonesia untuk `test`):**
   - **Otak Asisten NLP (`02_train_assistant_nlp_rtx4060.ipynb`):** manfaatkan pretrained **`indolem/indobertweet-base-uncased`** dari Hugging Face (dilatih pada 26 juta teks bahasa gaul Indonesia, punya sitasi akademik) + kamus slang publik Indonesia (*Colloquial Indonesian Lexicon / IndoCollex*) untuk memperkuat normalisasi slang & `train`; **Held-Out Test Set** tetap 100% ujaran asli mahasiswa Indonesia yang ditulis anotator terpisah dan dikunci SHA-256.
   - **Tier 2 NER Lowongan (`01_train_ner_indobert_rtx4060.ipynb`):** manfaatkan dataset lowongan kerja publik Indonesia dari Kaggle/Hugging Face (Jobstreet/Glints/Kalibrr Indonesia, bebas PII) **khusus untuk memperkaya split `train`** (500–2.000 lowongan beragam), **sementara `eval/golden/golden.jsonl` tetap 100% lowongan magang mahasiswa Indonesia asli berlabel ganda manusia** dengan cek anti-irisan organisasi (*zero org overlap*).
   - **Evaluasi Poster CV/OCR (`03_eval_poster_cv_ocr.ipynb`):** dievaluasi pada 30–50 poster magang Indonesia asli agar mencerminkan tipografi poster kampus/IG Indonesia nyata.

### Peta 3 Notebook `.ipynb` Lokal (Siap Jalankan oleh Pemilik GPU)

| # | Berkas Notebook (Target) | Domain & Tujuan | Model yang Dilatih / Diuji | Output Artefak Produksi |
|---|---|---|---|---|
| **1** | `ml/01_train_ner_indobert_rtx4060.ipynb` | **NLP / Deep Learning — Ekstraksi Syarat Lowongan (Tier 2 NER)** | Fine-tune `indobenchmark/indobert-base-p1` (14 entitas BIO, split per organisasi bebas bocor Golden Set) | `ml/artifacts/ner_indobert/model_int8.onnx` + `tokenizer/` + `model_card.json` → dipasang ke `NER_MODEL_PATH` |
| **2** | `ml/02_train_assistant_nlp_rtx4060.ipynb` | **NLP / ML + DL — Otak Asisten INTERNSYNC (Batch F2)** | Ablasi jujur **Tier A** (Rule+Slang) vs **Tier B** (TF-IDF Word+Char + Calibrated Linear + CRF) vs **Tier C** (`indolem/indobertweet-base-uncased` Joint Intent+Slot), grouped split 70/15/15, kalibrasi ambang `τ` | `ml/artifacts/assistant/model_int8.onnx` (atau artefak Tier B bila menang efisiensi) + `model_card.json` + `eval/reports/assistant-*.md` → dipasang ke `ASSISTANT_MODEL_PATH` |
| **3** | `ml/03_eval_poster_cv_ocr.ipynb` | **Computer Vision / OCR — Benchmark Poster Magang** | Evaluasi `eval/poster_eval.py` pada 30–50 poster nyata; eksperimen komparatif OCR lokal GPU (mis. PaddleOCR/EasyOCR) + Tier 1/NER vs Gemini Vision multimodal (keputusan adopsi OCR lokal wajib lewat ADR tersendiri) | `eval/reports/poster-benchmark-*.md` (tabel akurasi, latensi, & biaya per poster untuk laporan PKM-KI) |

### Aturan Kebersihan Git untuk Artefak Model
- File bobot berat (`ml/artifacts/**/*.pt`, `*.safetensors`, `*.onnx`, `*.bin`, `*.pkl`) **WAJIB masuk `.gitignore`** (tidak pernah di-commit ke repo git).
- Yang **WAJIB di-commit ke git** untuk reproduksibilitas ilmiah: kode pelatihan (`ml/`), skrip evaluasi (`eval/`), checksum dataset (`*.sha256`), `model_card.json` (hyperparameter, seed, hash dataset, metrik held-out), dan laporan markdown (`eval/reports/*.md`). Bobot `.onnx` rilis disimpan lokal / GitHub Releases.

### 3.6 Registri Dataset Publik Terverifikasi (GitHub, Hugging Face, & Kaggle)
Seluruh dataset eksternal di bawah ini hanya digunakan untuk **pengayaan kamus slang & split `train`** (disimpan lokal di `ml/data_raw/` yang ter-gitignore); *held-out test set* & *Golden Set* tetap 100% data asli mahasiswa Indonesia dengan `0` kebocoran.

| # | Nama Dataset & Sumber Resmi | Lisensi / Sitasi Akademik | Target Lokasi Lokal & Status | Kegunaan di INTERNSYNC |
|---|---|---|---|---|
| **1** | **Colloquial Indonesian Lexicon (*Kamus Alay*)** — GitHub `nasalsabila/kamus-alay` (`colloquial-indonesian-lexicon.csv`) · HF `SEACrowd/kamus_alay` | IEEE IALP 2018 (`DOI: 10.1109/IALP.2018.8629151`) · Salsabila et al. | `ml/data_raw/colloquial-indonesian-lexicon.csv` (`[x] Terunduh: 15.396 baris / 3.813 kata unik`) | Pasangan kata gaul/singkatan/elongasi/afiksasi → baku Indonesia untuk memperkuat `slang_normalizer` & augmentasi `train` **Otak Asisten (F7)** dengan *Protected Domain Blocklist*. |
| **2** | **IndoCollex** — GitHub `haryoa/indo-collex` (`data/full.csv` & `dict/inforformal-formal-Indonesian-dictionary.tsv`) · HF `SEACrowd/indocollex` | **MIT License** · Wibowo et al., *Findings of ACL-IJCNLP 2021* (`2021.findings-acl.280`) | `ml/data_raw/indocollex_full.csv` (`2.125 baris`) & `indocollex_dict.tsv` (`2.623 pasang`) (`[x] Terunduh — gabungan #1+#2 = 5.236 pasang unik`) | Dataset khusus **transformasi morfologi & imbuhan informal Indonesia** (`disemvoweling`, `sound-alter`, `affixation`) untuk menguji ketahanan normalizer & `train` **Otak Asisten (F7)**. |
| **3** | **IndoNLU EmoT & SmSA** — GitHub `indobenchmark/indonlu` (`emot_emotion-twitter` & `smsa_doc-sentiment-prosa`) | **Apache-2.0 License** · Wilie et al., *AACL-IJCNLP 2020* | `ml/data_raw/indonlu_emot_train.csv` (`3.523 tweet`) & `indonlu_smsa_train.tsv` (`11.000 kalimat`) (`[x] Terunduh: 14.523 kalimat`) | Kolam sampel percakapan & ulasan non-karir bahasa Indonesia asli (setelah difilter bebas kata kunci magang) untuk melatih guardrail **`out_of_scope`** super kebal (F7). |
| **4** | **Glints Indonesia Job Postings (`alflax77/glints-job-scraping`) & Multi-Portal SE Indonesia (`Alifahza30/se-competency-indonesia-`)** — Hugging Face & GitHub | **MIT License** (`alflax77/glints-job-scraping`) & Publik GitHub (wajib redaksi nomor pribadi & cek 0 irisan organisasi Golden Set) | `ml/data_raw/glints_dataset.csv` (`98,5 MB`) & `ml/data_raw/se_competency_jobs_cleaned_v2.csv` (`1,9 MB`) → `ml/data_raw/train_postings_hybrid.jsonl` (`[x] Terunduh & terkompilasi via ml/ner/build_hybrid_ner_corpus.py`) | Pengayaan split `train/val` **Notebook `01_train_ner_indobert_rtx4060.ipynb`** (Tier 2 NER 14 entitas BIO lintas jurusan IT & non-IT, 0 irisan Golden Set). |

### Tahap 6C — Batch G: Pematangan Produk & UX Hasil Uji Tim PKM Non-IT & Dosen Pembimbing (12 Sub-Step Atomik)

> **Keputusan Terkunci (2026-12-29):**
> - **Tahap 7 (Deploy Publik / Fase 9) DITUNDA PENUH** hingga seluruh sub-step Batch G selesai, diverifikasi penuh, dan diuji ulang oleh tim non-IT & dosen pembimbing.
> - **Prinsip Atomik 1 Sub-Step = 1 Cabang = 1 PR:** setiap sub-step difokuskan penuh pada 1 komponen produk agar arsitektur, desain UI/UX, privasi, dan pengujian mencapai kualitas produksi tertinggi tanpa kompromi.
> - **ADR Pengunci:** `docs/adr/0016-discovery-lowongan-legal-hybrid.md` (perluasan terukur Aturan Emas #4 untuk Discovery Legal tanpa scraping ilegal) & `docs/adr/0017-auto-portfolio-builder-web-pdf-pptx.md` (Auto-Portfolio `/portofolio` + web publik `/p/[slug]` opt-in privasi + PDF vektor → PPTX opsional).

#### Kelompok G1 — Fokus Magang, Dashboard Sidebar Ramah Non-IT & Spotlight Tour (3 Sub-Step)
- **Sub-Step G1.1 (`feat/g1-1-focus-practice-remove-sidang` — `MAT-26A` — Hapus Skenario Sidang Skripsi di Ruang Latihan):**
  1. Menghapus skenario `sidang` secara menyeluruh dari UI, skema API, prompt, persona, dan rubrik AI, serta `summary-tools.ts` sehingga Ruang Latihan 100% fokus pada kesiapan magang dengan **2 skenario tajam**: **Wawancara Magang (HR & User)** (*STAR*) & **Presentasi & Studi Kasus Magang** (*Pesan utama · Bukti/data · Ajakan*).
  2. Menjaga kompatibilitas baca mundur apabila ada riwayat sesi lama di database dengan nilai `sidang` (tidak pernah crash) + pembaruan OpenAPI `schema.d.ts` & seluruh tes AI/API/Web.
- **Sub-Step G1.2 (`feat/g1-2-app-sidebar-dashboard-hub` — `MAT-26B` — Workspace Dashboard Sidebar Kiri + Simplify Beranda Non-IT):**
  1. Memisahkan tegas shell **Halaman Publik** (`/`, `/masuk`, `/privasi` — tetap navbar floating sinematik) dengan shell **Workspace Aplikasi Setelah Login (`(app)`)** yang menggunakan **Sidebar Kiri** modern (collapsible desktop, bottom tab + drawer rapi di mobile, 100% token resmi).
  2. Mengelompokkan navigasi Sidebar secara kronologis mengikuti alur melamar magang:
     - **Utama:** `Beranda` (`/beranda`)
     - **Cari & Siapkan:** `Eksplor Magang` (`/lowongan`) · `Bedah Lowongan` (`/bedah` — pintu khusus tempel teks/tautan/poster agar Beranda tidak sesak) · `Portofolio` (`/portofolio`)
     - **Eksekusi:** `Papan Lamaran` (`/papan`) · `Ruang Latihan` (`/latihan`)
     - **Bawah Sidebar:** kartu mini profil → `Profil & Akun` (`/akun`) + tombol `Ulangi panduan`.
  3. Merombak **`/beranda`** menjadi **Command Center Simpel Ramah Non-IT**: sapaan personal + 3 angka ringkas progres, **4 Kartu Pintasan Fitur Utama** (deskripsi 1 kalimat bahasa sehari-hari, 1 klik langsung masuk), **Checklist 3 Langkah Awal** (*Lengkapi Profil/CV → Pilih/Bedah Lowongan → Latihan atau Buat Portofolio*), strip tenggat mendesak `≤ 3 hari`, dan ringkasan lamaran terakhir.
- **Sub-Step G1.3 (`feat/g1-3-spotlight-onboarding-tour` — `MAT-26C` — Interactive Spotlight Onboarding Tour ala Gojek / Shopee):**
  1. Membangun `apps/web/components/onboarding/spotlight-tour.tsx` yang menyorot elemen UI nyata langkah demi langkah (**maksimal 4 langkah super ringkas, 1 kalimat/langkah** agar tidak membuat user bosan):
     - Langkah 1: Peta fitur kronologis di Sidebar
     - Langkah 2: Eksplor Magang & Bedah Lowongan
     - Langkah 3: Papan Lamaran, Peta Persiapan, & Ruang Latihan 3D
     - Langkah 4: Asisten Chatbot INTERNSYNC di pojok kanan bawah
  2. Tombol wajib **`Lewati`** di setiap langkah, **`Kembali` / `Lanjut`**, indikator `1 dari 4`, aksesibilitas keyboard (`Esc` = lewati, trap fokus), hormat `prefers-reduced-motion`, persistensi status agar hanya tampil otomatis 1× untuk pengguna baru, plus tombol **"Ulangi tur panduan"** di sidebar bawah & halaman `/akun`.

#### Kelompok G2 — Eksplor Magang Otomatis Sesuai Profil & Integrasi Chatbot (3 Sub-Step)
- **Sub-Step G2.1 (`feat/g2-1-opportunity-feed-schema-seed` — `MAT-27A` — Skema Database, Seed 30+ Magang Indonesia Nyata & Opt-In Komunitas):**
  1. Migrasi Supabase `opportunity_feed` (kolom terstruktur: `title`, `company`, `domain`, `location`, `work_mode`, `min_semester`, `min_gpa`, `majors[]`, `skills[]`, `deadline`, `source_platform`, `source_url`, `source_type` = `'curated' | 'community_optin' | 'google_cse'`, `description`, `is_active`, `expires_at`) + tabel cache `opportunity_search_cache` (TTL 6–12 jam) + RLS aman (0 PII).
  2. Seed **30+ lowongan magang Indonesia nyata & lintas jurusan** (IT & non-IT: UI/UX, Data, Software, Marketing/PR, Akuntansi/Keuangan, HR, Desain, Bisnis/Operasional) + opsi centang sukarela (*opt-in*) **"Bagikan lowongan publik ini ke Eksplor Magang (tanpa data pribadimu)"** saat konfirmasi ekstraksi di `/hasil`.
- **Sub-Step G2.2 (`feat/g2-2-discovery-matching-api-google-cse` — `MAT-27B` — Mesin Matching Profil Deterministik + Google CSE Legal + Smart Radar Sosmed):**
  1. Mesin ranking kecocokan deterministik (`packages/ai/src/internsync_ai/discovery/` + unit tes, patuh Aturan Emas #1 & #3: 0 pengiriman profil ke AI eksternal) yang menghitung skor kesesuaian profil mahasiswa (jurusan, semester, keterampilan, mode kerja, tenggat aktif).
  2. Endpoint `GET /v1/opportunities` (pencarian keyword real-time, filter bidang/mode kerja/sumber, ranking profil) + adapter resmi **Google Custom Search JSON API** (`GOOGLE_CSE_API_KEY` + `GOOGLE_CSE_CX`, menyasar indeks publik lowongan magang Indonesia termasuk Glints/Dealls/Kalibrr/Karirhub/LinkedIn/postingan publik Instagram dengan tautan sumber asli + cache 6–12 jam + fallback mulus ke katalog lokal).
  3. Generator **Smart Keyword Radar Links** otomatis ke Instagram, TikTok, X, & LinkedIn berbasis profil & keyword mahasiswa.
- **Sub-Step G2.3 (`feat/g2-3-eksplor-magang-ui-chatbot-bridge` — `MAT-27C` — Halaman `/lowongan` Eksplor Magang + Integrasi Chatbot):**
  1. Halaman **`/lowongan` (Eksplor Magang)**: kolom pencarian keyword instan, filter bidang/mode kerja/sumber, kartu lowongan ber-lencana **kecocokan profil**, tenggat, sumber platform + **tautan asli**, tombol 1-klik **"Bedah & Cek Kelayakan"**, serta strip **3 Rekomendasi Cocok Profilmu** di `/beranda`.
  2. **Integrasi Chatbot Asisten (Intent ke-15 `search_opportunities`):** mahasiswa mengetik santai (*"cariin magang marketing remote buat semester 5"*, *"ada loker ui ux jakarta?"*) → Chatbot menampilkan kartu lowongan nyata beserta tautan asli & tombol 1-klik **Bedah & Cek Kelayakan**.

#### Kelompok G3 — Auto-Portfolio Builder (`/portofolio`, Modular Customizer + Chatbot Co-Designer, `/p/[slug]`, PDF & PPTX) (8 Sub-Step — rincian arsitektur di `docs/17-arsitektur-modular-portfolio-dan-codesigner.md`)
- **Sub-Step G3.1 (`feat/g3-1-portfolio-schema-design-blueprint` — `MAT-28A` — Bedah Referensi Desain, 3 Tema Studio, Skema DB & Auto-Fill Profil/CV):** *(Selesai — PR #146)*
  1. Mengunci **3 Template Desain Kelas Studio × 3 Palet Terkurasi** dalam `design/portfolio-themes.css`.
  2. Migrasi tabel `portfolios` dengan RLS ketat (`SELECT` publik HANYA jika `is_published = true`) + helper **Auto-Fill dari Profil & CV** (`apps/web/lib/portfolio/auto-fill.ts` + tes unit).
- **Sub-Step G3.2 + Poles G3.2B (`feat/g3-2-portfolio-studio-editor-preview` — `MAT-28B` — Studio Editor `/portofolio` + Live Split & Fullscreen Preview):** *(Selesai — PR #147–#148)*
  1. Halaman **`/portofolio`**: tombol 1-klik **"Isi otomatis dari Profil / CV"**, kelola proyek & foto profil/cover terkompresi lokal, pemilih 3 template × 9 palet, saklar **Privasi Opt-In**, validasi slug `/p/<nama-kamu>`, serta **Live Split & Fullscreen Preview**.
- **Sub-Step G3.3 (`feat/g3-3-public-portfolio-route-pdf-export` — `MAT-28C` — Web Publik `/p/[slug]` + Export PDF Vektor 1-Klik):** *(Selesai — PR #151)*
  1. Rute publik bermerek INTERNSYNC **`/p/[slug]`** (klien anon bebas cookie patuh RLS, OpenGraph meta tag, tombol salin tautan, status 404 sopan) + **Export PDF Vektor 1-Klik** langsung dari `/p/[slug]` maupun `/portofolio`.
- **Sub-Step G3.4A (`feat/g3-4a-portfolio-modular-schema-fonts` — `MAT-28E1` — Skema Modular `layout_config`/`custom_blocks`, Font Baru & Migrasi DB):** *(Selesai)*
  1. Migrasi aditif kolom `layout_config jsonb` & `custom_blocks jsonb` pada `public.portfolios` (+ Cloud push, `schema/001_init.sql`, `database.types.ts`, `export_service.py`, tes RLS).
  2. Muat font `Fraunces` & `Plus Jakarta Sans` via `next/font/google` + CSS `data-pf-font` & `data-pf-corner`, skema Zod lengkap (`4 Navbar × 4 Hero × 4 Font × 3 Sudut × 4 Proyek × 3 Pengalaman × 3 Skill × 3 Footer` + 5 jenis blok termasuk `achievements`/sertifikat), resolver default mundur-kompatibel, `applyPortfolioDesignPatch` anti-timpa, kompresor foto `≤ 120 KB` + batas total media `≤ 1,5 MB`, & unit tes.
- **Sub-Step G3.4B (`feat/g3-4b-modular-portfolio-renderer-blocks` — `MAT-28E2` — Unified Modular Renderer & 5 Blok Foto/Cerita/Sertifikat):** *(Selesai)*
  1. Merakit komponen modular `PortfolioNavbar` (4), `PortfolioHero` (4), `PortfolioProjects` (4), `PortfolioExperience` (3), `PortfolioSkills` (3), `PortfolioCustomBlock` (5: *Photo Grid*, *Photo Split*, *Spotlight Banner*, *Quote Manifesto*, *Achievements/Sertifikat*), dan `PortfolioFooter` (3) dengan `data-pf-section`, `loading="lazy"`, `.pf-avoid-break`, & paritas 100% di Editor, Fullscreen, `/p/[slug]`, & PDF Vektor.
- **Sub-Step G3.4C (`feat/g3-4c-portfolio-studio-customizer-ui` — `MAT-28E3` — UI Visual Customizer, Urutan Section, Blok Foto/Sertifikat, Auto-Scroll & Undo di `/portofolio`):** *(Selesai)*
  1. Menambahkan tab **Tata Letak & Font**, tab **Susunan & Foto** (naik/turun urutan section, sembunyi/tampil, **+ Tambah Blok** 5 jenis dengan unggah multi-foto lokal + caption + sertifikat), sinkronisasi *auto-scroll* pratinjau, indikator kapasitas media `≤ 1,5 MB`, tombol **Undo 1-klik** (stack 20 langkah), serta simpan penuh ke Supabase.
- **Sub-Step G3.4D (`feat/g3-4d-chatbot-portfolio-codesigner` — `MAT-28F` — Chatbot Portfolio Co-Designer / Tektokan Desain Real-Time):**
  1. Menambahkan **Intent #16 `customize_portfolio`** + parser bahasa santai Indonesia, baca *snapshot* desain non-PII, **3 Kartu Preset 1-Klik** untuk permintaan ambigu, & kurator bidang/mood (100% lokal, 0 PII keluar) + *live bridge* real-time ke `/portofolio` (dukungan multi-giliran, status `dirty` aman, + **Undo 1-klik** di balon chat) + tes unit & Playwright E2E.
- **Sub-Step G3.5 (`feat/g3-5-portfolio-pptx-export` — `MAT-28D` — Export PPTX Slide Terkendali, penutup Kelompok G3):**
  1. Generator slide `.pptx` client-side (via ADR 0018 dependensi `pptxgenjs` lazy-loaded) dengan batas karakter ketat per slot slide mengikuti tema, palet, `section_order`, `hidden_sections`, proyek, & blok foto/sertifikat kustom agar siap diedit di PowerPoint/Canva.

#### Kelompok G4 — Penguatan Ilmiah Evaluasi Ruang Latihan (2 Sub-Step)
- **Sub-Step G4.1 (`feat/g4-1-filler-context-precision` — `MAT-29A` — Deteksi Filler Sadar Konteks):**
  1. Memperhalus deteksi konteks `FILLER_LEXICON` di `apps/web/lib/practice/metrics.ts` agar kata normal dalam kalimat formal (*"saya jadi ketua panitia"*) tidak salah terhitung sebagai kata pengisi + 20+ tes regresi kalimat Indonesia.
- **Sub-Step G4.2 (`feat/g4-2-practice-rubric-eval-harness` — `MAT-29B` — Benchmark Ilmiah Rubrik STAR/Pitch untuk PKM-KI):**
  1. Menyusun **`eval/golden/practice_rubric.jsonl`** (30 transkrip jawaban mahasiswa beragam level + `PRACTICE_RUBRIC.sha256`) dan **`eval/practice_rubric_eval.py`** untuk mengukur akurasi, F1 per komponen STAR/Pitch, dan *Cohen's κ* sebagai bukti validitas rubrik Ruang Latihan di laporan PKM-KI.

### Tahap 7 — Fase 9: Pengerasan Produksi & Deploy Publik *(Ditunda hingga seluruh Tahap 6C — Batch G selesai)*
- **Cabang:** `feat/9-hardening-deploy-publik`
- **Temuan dibereskan:** `MAT-15`, `ENG-06` + seluruh checklist `docs/10` Fase 9
- **Inti pekerjaan:** Lighthouse CI (LCP ≤ 2,5 s, a11y ≥ 95), opsi Redis multi-worker, aktivasi Resend + `CRON_SHARED_SECRET` + `pg_cron`/GitHub Actions (`reminders` & `retention`), konfigurasi deploy Vercel (`apps/web`) & Fly.io/Render (`apps/api`), pembaruan Supabase Cloud Auth Redirect URLs, serta panduan deploy & penggunaan untuk uji 30–50 mahasiswa.

---

## 4. Pekerjaan Lapangan Paralel Tim (Non-Kode — Wajib untuk PKM-KI)

- [ ] **Golden Set 100–150 lowongan publik nyata** (`docs/annotation-guide.md` + `eval/inter_annotator.py`, κ ≥ 0,70, 0 pra-label LLM, kunci ulang `GOLDEN.sha256` + ADR, pisahkan `smoke.jsonl` vs `golden.jsonl`).
- [ ] **Validasi Mesin Kelayakan oleh 2 pakar** (`eval/eligibility_eval.py`, 50–100 pasangan).
- [ ] **Benchmark 30–50 Poster Magang Nyata** (`eval/poster_eval.py`).
- [x] **Pelatihan IndoBERT NER di GPU Lokal RTX 4060** (`ml/01_train_ner_indobert_rtx4060.ipynb` pada 2.200 lowongan hybrid bebas irisan organisasi → ONNX INT8 `124,63 MB` → ablasi jujur terarsip di `eval/reports/ner-indobert-ablation-rtx4060.md`: `rules+ner` v2 `company F1=0.8235` `P=1.00`, `location F1=0.7407` `P=0.91`, `overall_f1=0.7540` `+2,57%`, `halluc=0,00%`, `P50=46,73 ms / P95=89,52 ms`, biaya `$0,00`).
- [x] **Pelatihan & Ablasi Otak Asisten NLP di GPU Lokal RTX 4060** (`ml/02_train_assistant_nlp_rtx4060.ipynb`, Tier A vs Tier B vs Tier C IndoBERTweet v2 14 kelas `n=1.538`, 3 seed `mean=0.9962 ± 0.0033`, ONNX INT8 `106,21 MB` → arsip `eval/reports/assistant-ablation-rtx4060-v2.md`).
- [ ] **Korpus Bahasa Gaul Mahasiswa & Held-Out Test Set Asisten NLP (`MAT-17`)** (kumpulkan ≥ 300 ujaran asli dari mahasiswa berbeda yang tidak melihat data latih — termasuk singkatan, typo, campur ID-EN, & contoh `out_of_scope` — kunci `eval/golden/ASSISTANT.sha256` untuk benchmark bebas overfitting).
- [ ] **Uji Pengguna 30–50 Mahasiswa + Pembanding Chatbot Umum** (`docs/11` A1: waktu, kesalahan, skor SUS) + **Survei ≥ 100 mahasiswa** → arsip `evidence/`.

---

## 5. Tabel Pelacakan Progres (Checklist Hidup)

| Tahap | Cabang / PR | Cakupan Temuan | Status | Bukti Verifikasi Nyata |
|---|---|---|---|---|
| **Tahap 1 — Batch A (A1–A4)** | PR #101–#104 (`fix/mat-a1..a4`) | `MAT-01`–`06`, `ENG-01`, `ENG-07` | `[x] Selesai (A1–A4)` | **A1 (`MAT-04`, PR #101):** taksonomi v2 (126 skill, 51 jurusan/10 rumpun), `skill_eval` `P=1.0000`/`F1=0.7952`/Hard-Neg FP `0/30`, Tier 1 `core_f1=0.7185`. **A2 (`ENG-01`, PR #102):** `verify_image_evidence()` wajib di `extract_from_image()`. **A3 (`MAT-05`/`06`, `ENG-07`, PR #103):** Multi-Key Failover (`LLM_API_KEYS`), wiring `NER_MODEL_PATH`, & `await _aclose(client)`. **A4 (`MAT-01`–`03`, PR #104):** fix `422` konfirmasi URL/Poster saat consent ON, `extracted_text` URL + pratinjau poster lokal di `/hasil`, & `posting_id` pintas **Lanjut cek kelayakan**. |
| **Tahap 2 — Batch B (B1–B2)** | PR #105–#106 (`feat/mat-b1..b2`) | `MAT-07`, `ENG-02`–`05`, `UX-11` | `[x] Selesai (B1–B2)` | **B1 (`ENG-02`–`04`, `UX-11`, PR #105):** fix `_WORK_MODE` `"online"`, konteks `_DURATION`/`_START`, konflik numerik `ambigu`, `_requirement_text` bersih, lencana skill netral. **B2 (`MAT-07`, `ENG-05`, PR #106):** penguatan Tier 1 tabel/URL/bullet/deadline/posisi/lokasi + prompt + 10 fixture regresi anti-overfitting; `0.3.0-rules` `core_f1=0.8773` (`+22,9%`, `halluc=0%`, `$0`), live `0.3.0-cascade` `overall_f1=0.8770`, `exact=81.76%`, `contact=1.00`, `deadline=1.00`, `galat=0/20`. |
| **Tahap 3 — Batch C (Inti + Visual Studio)** | PR #90–#97 (`main` @ `e601bb3`) | `UX-01`–`03`, `UX-05`–`10`, `UX-12`–`15`, `SLOP-01`–`04` + Landing Sinematik, `/hasil`, `/papan`, `/masuk` (Password+Magic Link), CV Parser v2 2-Kolom, Popout Akun & `/akun` Pro | `[x] Selesai` | Seluruh 16/16 CI hijau di PR #90–#97; `check:tokens: OK`, `eslint: 0`, `tsc: 0`, `vitest: 37/37` file lulus, `next build: 19/19` route; Playwright live desktop & mobile `axe = 0`, `ovX = 0`, `consoleErrs = 0`. |
| **Tahap 3.5 — Batch C2 (C2.1–C2.2)** | PR #107–#108 (`feat/mat-c2-*`) | `SLOP-05`, `UX-16`–`18` + visual studio rute sisa (`/beranda`, `/mulai`, `/kelayakan`, `/peta`, `/latihan`, `/privasi`) | `[x] Selesai (C2.1–C2.2)` | **C2.1 (`UX-16`–`18`, PR #107):** strip tenggat mendesak `≤ 3 hari` `/beranda`, `OfflineBanner` PWA, pintasan `/akun#edit-profil` `/kelayakan`, & studio `/beranda`/`/mulai`/`/kelayakan`. **C2.2 (`SLOP-05`, `UX-16`, PR #108):** timeline `line-clamp-2` + kejelasan `Pengaturan peta` `/peta`, fallback aksesibel `/latihan`, & studio `/peta`/`/latihan`/`/privasi`; 39/39 file (173 tests) lulus + Playwright live `axe=0`, `ovX=0`, `consoleErrs=0`. |
| **Tahap 4 — Batch D (D1–D3)** | PR #109–#111 (`feat/mat-d1..d3`) | `MAT-09`–`13`, `MAT-20`–`22` (PDF panduan, ekspor `.ics`, catatan lamaran, hapus & bandingkan lamaran, latihan) | `[x] Selesai (D1–D3)` | **D1 (`MAT-09`, `MAT-20`, `MAT-22`, PR #109):** generator `.ics` RFC 5545 murni di browser + tombol kalender `/peta`, unggah PDF panduan kampus 100% lokal (`extract-pdf.ts`, 10 MB/25 hal), catatan pribadi `applications.notes` di `/peta` & `ApplicationCard` `/papan`. **D2 (`MAT-10`, `MAT-21`, PR #110):** aksi **Hapus lamaran** dengan dialog konfirmasi + cascade RLS & rollback optimistis di `/papan`, serta **Mode Bandingkan 2–3 Lowongan** deterministik (`compare.ts` + `CompareDialog`). **D3 (`MAT-11`, `MAT-12`, `MAT-13`, PR #111):** jembatan 1-klik `/kelayakan` & `/peta` → `/latihan?posting=<id>`, detail riwayat sesi lengkap di S6→S8 (tanggal, lowongan, tempo, & *Latihan lagi*), dan bank pertanyaan multi-bidang 5 domain + rotasi 3 set di `personas.py` & `PracticeService`; 428 AI + 181 API + 192 web tests lulus, Playwright `axe=0`, `ovX=0`. |
| **Tahap 5 — Batch E1** | PR #112 (`feat/8.11-reaksi-adaptif`) | `MAT-14` (Tahap 3) | `[x] Selesai` | Modul deterministik `apps/web/lib/practice/reactions.ts` + 5 unit tes (tempo > 170 kpm, jeda ≥ 5 dtk tanpa menyela, istilah teknis padat, jawaban tanpa hasil), integrasi ekspresi `motion-safe` & banner isyarat non-menghakimi di `AvatarStage2D`, serta saklar **Reaksi karakter** (on/off) di S6 & S7 `PracticeRoomClient`; 44/44 file (198 tests) lulus, Playwright `axe=0`, `ovX=0`. |
| **Tahap 5 — Batch E2 (E2.1–E2.3)** | `feat/e2-1..e2-3-*` (PR #130–#132) | `MAT-14A`–`14C` (ADR & Studio PBR 3D VRM + Dual-Source Lip-Sync/Prosedural/Suara + Polish Penuh `/latihan` S6/S7/S8) | `[x] Selesai (E2.1–E2.3)` | **E2.1 (`MAT-14A`, PR #130):** ADR `0015` (`three` + `@pixiv/three-vrm`), aset CC0 `penguji.vrm` (`12,52 MB`) + `manifest.json`, `avatar-stage-3d.tsx` Studio PBR (`RoomEnvironment` IBL, 3-Point Lighting bertoken, `ACESFilmicToneMapping`, `FOV 28°`, postur duduk alami), `webgl-guard.ts` + `avatar-stage-switch.tsx` (`dynamic import` khusus `/latihan` + auto-fallback 2D) + saklar 3D/2D S6/S7. **E2.2 (`MAT-14B`, PR #131):** Dual-Source Multi-Vowel Lip-Sync (`lipsync.ts`: `speechSynthesis.onBoundary` vokal Indonesia `aa/ih/ou/ee/oh` + fallback ritme vokal teks + antarmuka `AnalyserNode`), `vrm-animator.ts` (napas 4,2 dtk, kedip acak + *double-blink*, `vrm.lookAt` kontak mata + *micro-glance*, anggukan responsif `micLevel`, integrasi penuh 4 reaksi adaptif E1, hormat `prefers-reduced-motion`), pemilih suara `id-ID` terbaik di `use-tts.ts`, & bilah kontrol suara S7 (`0,9× / 1,0× / 1,15×`, **Putar ulang**, **Bisukan**). **E2.3 (`MAT-14C`):** Pre-flight **Cek mikrofon & audio** S6 (`Tes mikrofon` bar level langsung, 0 rekaman disimpan), dialog konfirmasi aman saat akhiri sesi `0` giliran, **Panduan kerangka STAR/Sidang/Pitch** buka/tutup di S7, *Mode ketik* auto-grow + `spellCheck={false}` + `Ctrl+Enter`, pil metrik per giliran di transkrip S7, serta tombol **Salin rangkuman** & strip **Dibanding sesi sebelumnya** di S8. |
| **Tahap 6 — Batch F (F1–F4)** | PR #113–#117 (`feat/assistant-f1..f4`, `fix/ml-checkpoint-disk-footprint`) | `MAT-16`–`19` (Otak Asisten NLP Bahasa Mahasiswa + Agentic UI Hybrid Popout/Full-Screen) | `[x] Selesai (F1–F4)` | **F1 (`MAT-16`, PR #113):** NLP slang/12 intent+OOS + korpus 295 terkunci `ASSISTANT.sha256` + laporan Tier A. **F2 + Uji Nyata RTX 4060 (PR #114–#115):** pipeline ML/DL + 3 notebook RTX 4060 (`save_only_model=True`, `0,82 GB`), run nyata `indolem/indobertweet-base-uncased` 3 seed (`mean=1.0000 ± 0.0000`, `EarlyStopping` Epoch `9–10`, `OOS-FTR=0.00%`, `ECE=0.0001`, `onnx_int8_exported=true`). **F3 (`MAT-18`/`19`, PR #116):** eksekutor aksi deterministik (`action-executor.ts`, `knowledge.ts`, 3 tingkat keamanan + Undo 1 klik + `canMove()`) & UI Hybrid Popout ↔ Full-Screen + Floating Maskot + Live Action Log (`AssistantShell`). **F4 (PR #117):** peningkatan ekstraksi slot & typo posesif (`Slot F1` naik `0.7850 → 0.8972` pada `test n=45` tanpa menyentuh `test`, `eval/reports/assistant-tier-a-v2.md`) + suite E2E Playwright permanen `apps/web/e2e/assistant.spec.ts` teruji nyata melawan Supabase Cloud (mutasi profil → auto-navigasi → Undo 1 klik → konfirmasi Level 3 → 0 kebocoran LLM eksternal → `axe=0` desktop & mobile). |
| **Tahap 6B — Batch F5–F7B (Asisten v2)** | PR #120–#124 (`feat/assistant-f5..f7b`) | `MAT-23`–`25B` (Morfologi Gaul + Protected Blocklist + `onnx_router.py` + RAG KB & `eval/rag_eval.py` + Prompt-Injection Guard + Multi-Intent Bridge + Streaming SSE ala Gemini + Auto-Kompresi Poster HP + Smart Free-Form Escalation & Persona Cair `F7A` + Korpus 1.538 14 Kelas, Safe Slang Compiler & Benchmark ONNX INT8 CPU `F7B`) | `[x] Selesai (F5–F7B)` | **F5 (`MAT-23`, PR #120):** Informal Morphological Analyzer + Protected Domain Blocklist, Layer-1 Prompt-Injection Guard, intent ke-14 `career_consult`, Secondary Action Detector, runtime opsional `onnx_router.py` (`ASSISTANT_MODEL_PATH`, teruji `5,2–10,6 ms` CPU), 6 berkas KB RAG (`65 chunks`) + BM25 lokal + `eval/rag_eval.py` (`n=30`: `R@1=1.0000`, `R@3=1.0000`, `MRR@3=1.0000`, `P95=0.56 ms`), endpoint SSE `POST /v1/assistant/chat` + migrasi `feedback` target `'assistant'`. **F6 (`MAT-24`, PR #121):** klien SSE + tombol Hentikan + memori 6 giliran, renderer Markdown aman, akordeon Thinking + badge Referensi RAG + Kartu Aksi 1-Klik + Feedback Privat 👍/👎, auto-kompresi poster kamera HP > 5 MB lokal `<canvas>` di `S0Workbench`. **F7A (`MAT-25A`, PR #123):** Smart Free-Form Escalation untuk ketikan bebas non-template, kontinuitas *follow-up* multi-giliran (`freeform_followup` + RAG konteks gabungan), terjemahan aksi bebas → Kartu Aksi 1-Klik, dan persona mentor Indonesia yang hangat, cair, & asik, terverifikasi Playwright multi-giliran (`axe=0`, `ovX=0`). **F7B (`MAT-25B`, PR #124–#125):** kompilator kamus slang aman (`build_slang_lexicon.py`: `5.066` pasangan dari `Kamus Alay 2018` + `IndoCollex 2021`, `0` token domain tertimpa), perluasan korpus 14 kelas (`295 → 1.538` ujaran, `train=1.129`/`val=204`/`test=205`, `460` IndoNLU EmoT/SmSA + *prompt-injection*, terkunci `ASSISTANT.sha256`), & hasil retrain nyata RTX 4060 v2 terarsip di `eval/reports/assistant-ablation-rtx4060-v2.md` (Tier A `Macro-F1=0.9348`, Tier B `Macro-F1=1.0000`/`OOS-FTR=0.00%`/`P95=41.75 ms`, Tier C IndoBERTweet 3-seed GPU `mean=0.9962 ± 0.0033` berhenti otomatis di Epoch `7–11`, ONNX INT8 `106,21 MB` `Macro-F1=0.9800`/`OOS-FTR=0.00%`/`ECE=0.0158` + tuning `SessionOptions` 2–4 thread `P50=36–54 ms`). |
| **Tahap 6C — Batch G0 (Spec & ADR)** | `docs/g0-spec-adr-roadmap-batch-g` | ADR `0016`–`0017`, `docs/07`, `docs/16`, `CHANGELOG.md` | `[x] Selesai` | Mengunci **ADR 0016** (Discovery Lowongan Legal Hybrid tanpa scraping ilegal), **ADR 0017** (Auto-Portfolio Builder `/portofolio`, web publik `/p/[slug]` opt-in privasi, PDF vektor → PPTX), fokus Ruang Latihan tanpa `sidang` di `docs/07`, & peta kerja 12 sub-step atomik `G1.1`–`G4.2` di `docs/16`. |
| **Tahap 6C — Batch G1 (G1.1–G1.3)** | `feat/g1-1..g1-3-*` (PR #134–#139) | `MAT-26A`–`26C` (Hapus `sidang`, Sidebar Dashboard + Simplify Beranda + `/bedah`, Spotlight Onboarding Tour ala Gojek/Shopee) | `[x] Selesai (G1.1–G1.3)` | **G1.1 (`MAT-26A`, PR #134):** skenario `sidang` dihapus menyeluruh dari `packages/ai`, prompt, API (menolak `sidang` 422), OpenAPI, & UI S6 `/latihan` 2 kolom fokus magang. **G1.2 + Poles G1.2B/C (`MAT-26B`, PR #135–#138):** Workspace Dashboard **Deep Navy Studio Sidebar** *Flex Viewport-Locked* (0 scroll sidebar, 0 overlap, collapsible `256px/78px`, pengelompokan kronologis *Utama / Cari & siapkan / Eksekusi*, mobile left drawer + 4-tab bawah, popout akun kanan atas), halaman khusus **`/bedah`**, pratinjau jujur **`/lowongan`** & **`/portofolio`**, dan rombak **`/beranda`** 2-kolom editorial ramah non-IT dengan `ProfileProgressRing`. **G1.3 (`MAT-26C`, penutup G1):** Interactive 4-Step **Spotlight Onboarding Tour** (`spotlight-tour.tsx` + `tour.ts`: masker potongan SVG `--navy` + cincin `--sky`, `Lewati` di setiap langkah, `Kembali/Lanjut`, `Esc`/panah/*focus trap*, auto-run 1× untuk mahasiswa baru di `/beranda`, terhubung ke `Panduan alur` sidebar/drawer & `Ulangi tur panduan` di `/akun`). |
| **Tahap 6C — Batch G2 (G2.1–G2.3)** | `feat/g2-1..g2-3-*` (PR #143–#145) | `MAT-27A`–`27C` (Skema & Seed 34 Magang ID + Matching Deterministik & Google CSE Legal + Halaman `/lowongan` & Integrasi Chatbot) | `[x] Selesai (G2.1–G2.3)` | **G2.1 (`MAT-27A`, PR #143):** migrasi `20261230090000_opportunity_feed_and_cache.sql` (`opportunity_feed` + `opportunity_search_cache`, RLS baca-saja/tulis `service_role`, `purge_expired_data()`), seed idempoten **34 program magang resmi Indonesia** lintas 9 bidang, opt-in **Bagikan ke Eksplor Magang** di `/hasil` & `ConfirmService` (`redact_pii()`, 0 `user_id`), + tes RLS/API/Web. **G2.2 (`MAT-27B`, PR #144):** mesin ranking kecocokan profil deterministik (`packages/ai/src/internsync_ai/discovery/`, 0 LLM, 0 PII keluar) + Smart Keyword Radar 6 kanal (`Glints`, `Dealls`, `LinkedIn`, `Instagram`, `TikTok`, `X`), endpoint `GET /v1/opportunities` + adapter resmi Google CSE (`GOOGLE_CSE_API_KEY` + `GOOGLE_CSE_CX`, cache 8 jam), regenerasi OpenAPI `schema.d.ts`, & klien web `lib/api/opportunities.ts`. **G2.3 (`MAT-27C`, penutup G2):** halaman penuh **`/lowongan` (Eksplor Magang)** dengan pencarian keyword, filter 9 bidang/mode kerja/sumber, lencana skor & alasan kecocokan profil, tombol 1-klik **Bedah & Cek Kelayakan** (*prefill* otomatis `/bedah`), tautan sumber resmi, & panel **Radar Pencarian Langsung**; strip **3 Rekomendasi Cocok Profilmu** di `/beranda` & hapus lencana `Segera` di sidebar; serta **Chatbot Intent #15 `search_opportunities`** lengkap dengan kartu lowongan 1-klik di jendela obrolan. |
| **Tahap 6C — Batch G3 (G3.1–G3.5)** | `feat/g3-1..g3-5-*` | `MAT-28A`–`28F` (3 Tema Studio + Editor `/portofolio` + Web Publik `/p/[slug]` & PDF Vektor + Modular Layout/Blok Foto & Chatbot Co-Designer `docs/17` + PPTX) | `[~] Berjalan (G3.1–G3.4C selesai; lanjut G3.4D–G3.5)` | **G3.1 (`MAT-28A`, PR #146):** 3 Template Studio × 3 Palet WCAG AA ≥ 4,5:1 (`design/portfolio-themes.css`), migrasi `public.portfolios` + RLS + tes Postgres nyata, serta paket `apps/web/lib/portfolio/`. **G3.2 + Poles G3.2B (`MAT-28B`, PR #147–#148):** 3 renderer template studio Awwwards-grade (*Organic Arch*, *Browser Mockup*, *SVG Inverted-Corner Cutout*, *surface-inverted finale*, unggah foto profil lokal `avatar_data_url`), Studio Editor `/portofolio` + Pratinjau Layar Penuh 100%, & lepas lencana `Segera`. **G3.3 (`MAT-28C`, PR #151):** rute web publik bermerek INTERNSYNC **`/p/[slug]`** (`public-loader.ts` klien anon bebas cookie patuh RLS `is_published=true`, OpenGraph/Twitter meta dinamis bebas bocor IPK/email, halaman 404 sopan `not-found.tsx`, bilah aksi `PublicPortfolioToolbar`), serta **Export PDF Vektor 1-Klik** (`print.ts` + `@media print` di `portfolio-themes.css`) langsung dari `/p/[slug]` maupun dari `/portofolio` bahkan saat masih Draft privat. **G3.4A (`MAT-28E1`, PR #154):** migrasi aditif `20261230150000_portfolios_modular_layout.sql` (`layout_config` + `custom_blocks` + check constraint JSONB, Cloud push, mirror, types, `export_service.py`, tes RLS), font baru `Fraunces` & `Plus Jakarta Sans` + token CSS `data-pf-font` (4) & `data-pf-corner` (3), serta `apps/web/lib/portfolio/layout.ts` (Zod lengkap, 5 jenis blok termasuk `achievements`, resolver mundur-kompatibel, `applyPortfolioDesignPatch` anti-timpa, kompresor `≤ 120 KB`, batas media `≤ 1,5 MB`, & unit tes). **G3.4B (`MAT-28E2`, PR #155):** **Unified Modular Renderer** (`components/portfolio/sections/`: `PortfolioNavbar` 4 varian bebas tautan mati, `PortfolioHero` 4 varian, `PortfolioProjects` 4 varian, `PortfolioExperience` 3 varian, `PortfolioSkills` 3 varian, `PortfolioCustomBlockView` 5 jenis blok termasuk `achievements`/sertifikat, `PortfolioFooter` 3 varian) pada satu `PortfolioRenderer` tunggal dengan `data-pf-font`/`data-pf-corner`/`data-pf-section`, `loading="lazy"`, & `.pf-avoid-break` untuk PDF A4. **G3.4C (`MAT-28E3`):** Upgrade Studio Editor `/portofolio` dengan tab **Tata Letak** (`portfolio-layout-customizer.tsx`: 8 pemilih gaya visual + saklar Marquee + reset bawaan tema), tab **Susunan & Foto** (`portfolio-blocks-editor.tsx`: meter kapasitas media lokal `≤ 1,50 MB`, naik/turun urutan section, tampil/sembunyikan section bawaan, editor 5 jenis blok bebas dengan unggah multi-foto lokal `≤ 120 KB` + caption + sertifikat), sinkronisasi *auto-scroll* pratinjau `data-pf-section`, serta **Undo 1-klik** 20 langkah; lulus tes komponen & Playwright Desktop/Mobile (`axe=0`, `ovX=0`). |
| **Tahap 6C — Batch G4 (G4.1–G4.2)** | `feat/g4-1..g4-2-*` | `MAT-29A`–`29B` (Presisi Konteks Filler + Benchmark Ilmiah `eval/practice_rubric_eval.py`) | `[ ] Belum mulai` | — |
| **Tahap 7 — Fase 9** | `feat/9-hardening-deploy-publik` | `MAT-15`, `ENG-06`, Fase 9 *(ditunda hingga Batch G selesai)* | `[ ] Ditunda sampai Batch G selesai` | — |
| **Lapangan PKM-KI** | Non-kode (`evidence/` + ADR) | `MAT-08`, Fase 10 | `[ ] Berjalan paralel` | — |
