# 06 — UI/UX dan Desain Visual

Referensi visual statis: `design/reference/ui-board.html` (buka di browser). Token: `design/tokens.css` (sumber tunggal, diimpor langsung oleh `apps/web/app/globals.css` dan dipetakan lewat `@theme inline`), `design/tokens.json`; `design/tailwind.preset.ts` hanya rujukan lama (Tailwind v4 tidak memakai `tailwind.config.ts`). **Ikuti token dan arah di dokumen ini, bukan salin piksel.**

## 1. Arah kreatif: "Lembar Bedah"
Produk ini membedah dokumen: lowongan yang acak dibaca, ditandai, dan dijadikan daftar. Bahasa visualnya meminjam **dokumen yang dianotasi**: teks asli dengan sorotan Sky Blue, kutipan bergaya mono, garis tipis seperti kertas bergaris, penanda status di tepi (gutter), dan jalur (route) tenggat. Hasilnya terasa seperti alat kerja yang tenang dan tepercaya, bukan dashboard SaaS generik.

**Tiga tanda tangan visual**
1. **Teks yang disorot.** Di lembar bedah, kutipan dalam lowongan disorot dan terhubung dengan kartu syarat di sebelahnya (hover/fokus menyorot keduanya).
2. **Jalur tenggat.** Peta persiapan digambar sebagai jalur horizontal dengan tonggak-tonggak yang dihitung mundur dari tenggat, bukan daftar centang biasa.
3. **Panggung latihan.** Ruang Latihan berupa panggung Deep Navy dengan karakter penguji sebagai satu-satunya titik fokus.

## 2. Anti "AI slop" (dilarang)
- Gradien ungu/biru-ungu, blob, glassmorphism, neon, bayangan berlebihan.
- Emoji sebagai ikon (gunakan Lucide). Ilustrasi stok orang tersenyum menatap laptop.
- Hero tengah dengan tiga kartu fitur berikon identik. Semua serba tengah dan simetris.
- Sapaan "Welcome back 👋", kata "magic", "seamless", "revolusioner", "powered by AI" sebagai judul.
- Teks abu-abu kecil kontras rendah. Tombol tanpa label jelas.
- Menambah warna di luar token. Font selain tiga di bawah.
- Angka atau grafik tanpa makna (data hias).

## 3. Warna
| Token | Hex | Peran |
|---|---|---|
| `navy` | #102A56 | Teks utama, judul, nav aktif, panggung latihan, panel merek |
| `blue` | #2878F0 | Progres, ikon aktif, mikrofon, aksen non-teks |
| `action` | #1F63D6 | **Fill tombol yang membawa teks putih** (Digital Blue asli 4,2:1 di bawah AA; varian ini 5,5:1) |
| `sky` | #8ECDF5 | Sorotan kutipan, indikator, aksen di atas navy |
| `cloud` | #EAF4FF | Latar kanvas dan kartu sekunder |
| `white` | #FFFFFF | Permukaan kartu dan form |
| `ink-muted` | #4A5B7A | Teks sekunder (7:1 di putih) |
| `line` | #D3E3F7 | Garis dan batas |
| `ok/warn/danger` + `*-bg` | lihat token | Status; **selalu** disertai ikon dan teks |
Kontras yang dijamin: navy di putih 14,6:1; muted di putih 7:1; putih di `action` 5,5:1; sky di navy 8,7:1.

## 4. Tipografi
- **Sora 600** untuk judul dan angka penting. **Public Sans 400/500/600** untuk isi. **IBM Plex Mono 400** untuk kutipan sumber dan kode.
- Skala: 12 / 14 / 16 / 18 / 22 / 28 / 40. Teks isi minimum 16 px di mobile, 14 px untuk keterangan sekunder (tidak lebih kecil dari 12 px).
- Line-height isi 1,5; judul 1,2–1,3. Panjang baris maksimum 70 karakter. Kata Indonesia panjang: izinkan `overflow-wrap:anywhere` pada kartu sempit.
- Muat font via `next/font` (Google Fonts), `display: swap`, subset latin.

## 5. Ruang dan bentuk
Dasar 4 px (4/8/12/16/20/24/32/40/48). Radius 10 (kontrol), 14 (kartu), 20 (panel besar). Garis 1 px `line`; bayangan hanya `shadow-card` untuk kartu mengambang dan `shadow-float` untuk kartu contoh di panel merek. Target sentuh ≥ 44 px.

## 6. Layout
- Breakpoint: 640 / 768 / 1024 / 1280. Kontainer maks 1200 px, grid 12 kolom di desktop.
- **Shell aplikasi:** desktop = bilah atas (logo, tautan Beranda/Papan/Latihan, avatar). Mobile = bilah bawah 4 tab (Beranda, Papan, Latihan, Akun) dengan area aman (safe-area).
- Asimetri yang disengaja: panel merek Deep Navy 40% + ruang kerja 60% di landing; lembar bedah 55/45.
- Hindari semua serba tengah. Judul rata kiri, ruang putih yang tegas.

## 7. Layar (spesifikasi)
Setiap layar wajib punya keadaan: memuat (skeleton), kosong, galat, dan berhasil.

### S0 Beranda dan landing (tamu dan masuk)
Navbar sticky transparan di atas hero Deep Navy lalu beralih solid Cloud + garis batas saat discroll, dilengkapi menu hamburger mobile (Sheet bawah).
Hero full-bleed Deep Navy: judul display Sora 56–64 px dengan sapuan stabilo Sky 400 ms pada kata "syaratnya.", berdampingan dengan panggung pembedahan visual (`HeroDissectionStage`) yang menampilkan maskot burung hantu matte clay 3D berkacamata Sky Blue sedang menyorot lembar lowongan (`apps/web/public/images/mascot/hero-owl-dissect.jpg`), 3 chip bukti syarat yang meluncur masuk, dan tombol "Putar ulang". Kartu workbench (`S0Workbench` dengan tombol 1-klik "Isi contoh lowongan", `PasteBox`, tombol "Baca lowongan", dan tautan "atau unggah poster (segera hadir)") bersama kartu "Lamaran terakhir" menumpang di batas bawah hero Navy → Cloud.
Di bawahnya tersusun 7 seksi padat & visual-first: (1) strip marquee pelan berisi 17 bidang asli dari `schema/extraction.schema.json`, (2) slider interaktif Sebelum/Sesudah (adegan maskot dikelilingi feed lowongan berantakan `before-chaos.jpg` vs lembar bedah rapi `.paper-ruled`), (3) scroll bercerita 4 tahap ringkas dengan nomor baris dokumen di gutter kiri + panel tangkapan layar asli aplikasi yang dominan (`apps/web/public/images/shots/{hasil,kelayakan,peta,papan}.png`, 8/12 kolom) + garis SVG jalur tenggat yang tergambar saat discroll, (4) simulator kelayakan deterministik interaktif (stepper semester, slider IPK, centang dokumen, chip keterampilan) dengan potret maskot reaktif yang berganti pose otomatis sesuai status kelayakan (`owl-pass.jpg` ↔ `owl-think.jpg`), (5) panggung privasi visual-first Deep Navy (`owl-vault.jpg` + saklar 2 jalur "Apa yang dikirim ke AI?" / "Apa yang tetap di akunmu?"), (6) akordeon FAQ 5 pertanyaan asli dari `docs/11`, dan (7) pita penutup Cloud berdampingan dengan maskot penutup (`owl-cta.jpg`) + footer Deep Navy dengan watermark SVG `INTERNSYNC` halus serta tautan produk/privasi/GitHub.
Mikro-interaksi menghormati `prefers-reduced-motion` (sapuan stabilo, pembedahan hero, garis SVG, dan marquee berhenti otomatis).

### S1 Onboarding profil (3 langkah, boleh dilewati)
Bilah atas membawa logo `INTERNSYNC` dan tautan "Lewati ke beranda". Header Deep Navy menampilkan `owl-cta.jpg` dan penunjuk progres 3 langkah (`1 Studi · 2 Keterampilan · 3 Dokumen`). Di bawahnya kartu putih berisi langkah aktif: langkah 1 program studi dan semester; 2 keterampilan (chip pilih/hapus ≥ 44 px dengan saran dari taksonomi + input bebas); 3 dokumen yang dimiliki (centang ≥ 44 px). Satu pertanyaan per layar di mobile, progres "Langkah X dari 3".

### S2 Lembar bedah (hasil ekstraksi)
Berjalan di dalam shell aplikasi (`AppHeader` desktop + `AppTabBar` mobile, kontainer maks 1200 px) dengan tautan balik ke Beranda dan penunjuk 3 langkah (`1 Lembar bedah → 2 Cek kelayakan → 3 Peta persiapan`).
Header Deep Navy menampilkan judul posisi, perusahaan, chip ringkasan nilai utama yang ditemukan (lokasi, cara kerja, durasi, tenggat berformat Indonesia), potret kecil maskot `hero-owl-dissect.jpg`, dan ringkasan cakupan (`X / 17` bidang terbaca, jumlah `perlu dicek`, jumlah `kosong`).
Desktop 44/56. Kiri (sticky): teks lowongan di atas permukaan bergaris kertas `.paper-ruled` dengan sorotan `--hl` / `--hl-strong` pada setiap kutipan (`EvidenceText`), penghitung kutipan, tombol lompat antar-kutipan `↑ / ↓`, dan strip sorotan aktif di bawahnya. Kanan: filter status (`Semua`, `Ditemukan`, `Perlu dicek`, `Belum disebutkan`) serta 17 bidang dalam 3 kelompok (*Ringkasan posisi*, *Syarat kelayakan & dokumen* bertanda "Dipakai cek kelayakan", *Benefit & kontak*). Fokus/hover/klik pada kartu menegaskan dan menggulir sorotan di teks, dan sebaliknya. Nilai terformat Indonesia (tanggal `20 Jan 2027`, desimal koma `3,00`, daftar sebagai chip), dapat disalin (`Salin`), diubah di tempat (klik nilai atau tombol `Ubah`), dan diurungkan per bidang (`Urungkan`). Dock bawah lengket: jumlah koreksi, disclaimer `§11`, dan tombol utama "Konfirmasi hasil" (atau "Masuk untuk menyimpan" bagi tamu). Mobile: tab "Syarat | Teks asli", kartu penuh lebar, dock ringkas tepat di atas `AppTabBar`.
Keadaan khusus: bidang `ambigu` ("Perlu dicek") memakai aksen kiri `--warn` dan catatan `§11`; bidang `tidak_disebutkan` memakai kartu ringkas bergaris putus-putus dan teks "Tidak ada di lowongan. Isi sendiri bila kamu tahu." + tombol "Isi sendiri". Bila izin "Simpan teks lowongan" mati atau mode tamu aktif, kartu informasi ringkas tampil tepat di bawah header. Keadaan kosong/belum masuk menampilkan kartu ber-maskot (`owl-think.jpg` / `owl-vault.jpg`).

### S3 Kelayakan
Rute `/kelayakan/[id]` (`posting_id`), wajib masuk.
Bar navigasi menampilkan tautan `← Papan lamaran`, pintasan opsional `Lihat lembar bedah` (`/hasil/[extractionId]`), dan penunjuk 3 langkah (`✓ Lembar bedah → 2 Cek kelayakan [aktif] → 3 Peta persiapan`).
Header Deep Navy menampilkan keterangan `Mesin aturan deterministik · tanpa LLM · versi {engine_version}`, judul posisi, perusahaan, chip tenggat berformat Indonesia (dibaca non-blocking dari `postings` via RLS), potret maskot reaktif (`owl-pass.jpg` bila `layak`, `owl-think.jpg` bila `perlu_verifikasi` / `belum_layak`), dan meter progres `X / Y` syarat wajib terpenuhi.
Di bawahnya tampil pita ringkasan `EligibilityBanner` (tepi kiri 6 px sesuai status), lalu grid 2 kolom asimetris di desktop (`1fr / 360px`):
- **Kiri:** kartu **Rincian syarat mutlak** (bilah progres + **ledger** `CriterionRow` ber-ikon status di gutter kiri, chip status, perbandingan `Syarat` vs `Profilmu`, alasan satu baris, dan tautan tindakan lanjutan), diikuti kartu akordeon "Bagaimana ini dihitung?" (daftar aturan, tabel bobot × kecocokan keterampilan, rumus, dan versi mesin).
- **Kanan (sticky):** kartu **Kecocokan keterampilan** (persentase besar, bilah progres, daftar chip kecocokan per keterampilan — indikator kedekatan saja, bukan penentu kelayakan) dan kartu **Langkah berikutnya** (CTA utama `Lihat peta persiapan` ke `/peta/[postingId]`, tombol sekunder `Perbarui profilku` ke `/akun`, serta disclaimer `§11`).
Bila profil belum ada atau belum masuk, layar menampilkan kartu ber-maskot (`owl-think.jpg` / `owl-vault.jpg`) dengan ajakan "Isi profil" ke `/mulai` atau "Masuk ke akun".

### S4 Peta persiapan
Rute `/peta/[postingId]`, wajib masuk.
Bar navigasi menampilkan tautan `← Kembali ke kelayakan`, pintasan `Lihat papan`, dan penunjuk 3 langkah (`✓ Lembar bedah → ✓ Cek kelayakan → 3 Peta persiapan [aktif]`).
Header Deep Navy menampilkan judul posisi, perusahaan (dibaca dari `postings` via RLS), chip tenggat berformat Indonesia + hitung mundur (`H-X` / `Hari ini` / `Lewat X hari`), potret maskot reaktif (`owl-cta.jpg` saat berjalan ↔ `owl-pass.jpg` saat 100% selesai), dan meter progres `X dari Y selesai`.
Di bawahnya tampil kartu **Jalur tenggat** (`RouteTimeline` ber-garis penghubung antar-tonggak: horizontal di desktop, vertikal di mobile), lalu grid 2 kolom asimetris `1fr / 360px`:
- **Kiri:** kartu **Daftar tugas persiapan** (bilah progres, filter `Semua` / `Belum selesai` / `Selesai`, `TaskItem` centang ≥ 44 px dengan label sumber `"Dari panduan yang kamu tempel"` dan chip `"Mendesak"` hanya untuk tugas yang belum selesai, serta input tanggal `≥ 44 px` sejajar di kanan).
- **Kanan (sticky):** kartu **Tambah tugas sendiri**, kartu **Punya panduan magang dari kampusmu?** dengan tombol `Tempel panduan` (dialog tempel & pilih langkah ber-target sentuh ≥ 44 px; penjelasan privasi: hanya kamu yang menempelkannya, kami tidak menghubungi kampusmu), serta kartu pintasan **Pantau di papan lamaran** + disclaimer `§11`.

### S5 Papan lamaran
Rute `/papan`, wajib masuk.
Header Deep Navy menampilkan judul "Papan lamaran", CTA `+ Tempel lowongan baru`, potret maskot `owl-cta.jpg`, dan ringkasan aktif (`X lamaran aktif`, jumlah sedang disiapkan, sudah dilamar, serta tenggat ≤ 3 hari). Di bawahnya terdapat bilah pencarian instan (posisi/perusahaan) dan saklar filter `Tenggat dekat`.
Desktop: 6 kolom per status (`Tersimpan`, `Persiapan`, `Siap`, `Dilamar`, `Wawancara`, `Hasil`) dalam satu baris pada ≥1280 px (grid) tanpa gulir horizontal; tiap kolom memiliki aksen garis atas bertoken sesuai tahap, penghitung mono, dan zona jatuhan putus-putus saat kosong. Kartu `ApplicationCard` dapat diseret lewat tombol pegangan khusus (`≥ 44 px`, tanpa nested interactive) dan **juga** dapat dipindah lewat menu "Pindahkan ke…" (aksesibilitas keyboard), menampilkan posisi, organisasi, tenggat (`warn` bila ≤ 3 hari), bilah progres tugas, dan tautan `Peta persiapan →` (`≥ 44 px`). Mobile: chip filter status di atas, daftar kartu. Lamaran berstatus `withdrawn` tampil di bagian "Ditarik" di bawah papan; keadaan papan kosong menampilkan kartu ber-maskot `owl-think.jpg`.

### S6 Latihan: pilih situasi
Header Deep Navy ("Panggung latihan") memuat penjelasan privasi bahwa rekaman suara tidak pernah disimpan dan penyimpanan transkrip mati secara bawaan, berdampingan dengan `owl-cta.jpg`. Tiga kartu pilihan (`Wawancara magang`, `Sidang tugas akhir`, `Presentasi singkat`) dengan ikon Lucide (`Briefcase`, `GraduationCap`, `Presentation`). Segmen "Gaya penguji: Ramah | Standar | Tegas" dengan pratinjau perilaku tiap gaya. Sebelum backend Fase 8 aktif, tombol "Mulai latihan" tampil nonaktif jujur ("segera di Fase 8") dengan pintasan ke `/papan`; opsi "Gunakan lowongan ini" dan sesi aktif menyusul di Fase 8.

### S7 Latihan: sesi
Panggung Deep Navy (gradien navy-2 → navy). Karakter di tengah, lencana status (Mengajukan pertanyaan, Mendengarkan, Berpikir), pengukur level suara, bubble pertanyaan, timer. Kontrol bawah: Jeda, mikrofon besar `blue` dengan cincin, Selesai. Desktop: panel kanan "Transkrip langsung" dan "Umpan balik langsung" (tempo, kata pengisi, jeda). Mobile: transkrip dalam bottom sheet. Detail di `07`.

### S8 Rangkuman latihan
Kartu metrik dengan bilah (tempo, kata pengisi, jeda, struktur jawaban), kartu "Saran" (satu hal paling berdampak), tombol "Ulangi dengan pertanyaan baru" dan "Ganti situasi". Catatan: angka adalah cara menyampaikan, bukan penilaian pribadi.

### S9 Akun, data, dan privasi
Header Deep Navy menampilkan potret `owl-vault.jpg`, email masuk, versi kebijakan aktif, dan tombol "Keluar". Desktop memakai grid 2 kolom asimetris (`1fr / 360px`): kiri berisi kartu **Profil** (program studi, semester, keterampilan, dokumen) dan kartu **Persetujuan** (3 saklar append-only `policy_version=v1`: Pengingat tenggat, Simpan teks lowongan, Simpan transkrip latihan mati bawaan + tautan ke `/privasi`); kanan (sticky) berisi kartu navy `DataFlowNote` ("Data yang dikirim ke AI") dan kartu **Ekspor dan hapus** ("Ekspor data saya" mengunduh satu berkas JSON; "Hapus akun" membuka dialog konfirmasi dua langkah ber-input tepat `"HAPUS"` sebelum tombol destruktif aktif, lalu sesi lokal ditutup dan pengguna kembali ke beranda).

### Halaman privasi (publik)
Rute `/privasi`, dapat dibuka tanpa masuk. Satu kolom maksimal 3xl: label mono "Privasi", judul "Kebijakan privasi", paragraf pembuka, baris "Berlaku sejak … · versi v1", kotak "Isi halaman" berisi tautan anchor, lalu tujuh bagian berisi daftar istilah–penjelasan (garis pemisah), ditutup kartu navy "Kontak" dan tautan ke Beranda/Akun. Tautan masuk dari nav beranda dan dari halaman Akun.

### S10 Masuk
Bilah atas membawa logo `INTERNSYNC` dan tautan kembali ke Beranda. Kartu split editorial dua kolom di desktop: kiri panel Deep Navy dengan `owl-vault.jpg`, lencana "Tanpa kata sandi", penjelasan "Kami kirim tautan ke emailmu. Tanpa kata sandi.", dan 3 jaminan privasi; kanan formulir satu kolom email, tombol "Kirim tautan masuk", tautan ke `/privasi` (≥ 44 px), serta keadaan "Cek emailmu" dengan kirim ulang (jeda 60 detik) dan "Ganti email".

### S11 Bantuan, 404, galat
Pesan manusiawi dan tindakan jelas ("Lowongan ini tidak bisa dibuka. Tempel teksnya saja, ya.").

## 8. Komponen domain (di `apps/web/components/domain/`)
| Komponen | Catatan |
|---|---|
| `PasteBox` | Textarea besar, penghitung karakter, drag-drop poster, validasi panjang |
| `EvidenceText` | Merender teks dengan rentang sorotan (`start/end`), mengirim hover/fokus ke `FieldCard`, mendukung navigasi keyboard antar-sorotan |
| `FieldCard` | label, nilai, kutipan, `StatusChip`, edit di tempat, tombol "Salin" |
| `StatusChip` | ikon + teks, varian ok/warn/danger/neutral |
| `CriterionRow` | gutter status, alasan, `ActionLink` |
| `EligibilityBanner` | status keseluruhan, tepi kiri 6 px |
| `RouteTimeline` | jalur tenggat horizontal/vertikal, tonggak, "hari ini" |
| `TaskItem` | centang besar (≥ 44 px), tanggal, chip mendesak, label sumber |
| `KanbanBoard`/`BoardList` | seret + menu pindah, kartu aplikasi |
| `ConsentDialog`, `DataFlowNote` | persetujuan dan penjelasan data |
| `AvatarStage` | kanvas karakter, status, `LevelMeter`, bubble |
| `MetricBar` | label, nilai, bilah, penjelasan |
| `EmptyState`, `ErrorState`, `Skeleton`, `Toast` | semua keadaan |

## 9. Gerak
Sorotan menyapu kiri-ke-kanan 400 ms ease-out saat hasil tampil (satu kali). Kartu muncul bertahap 50 ms. Tombol memakai transisi warna 120 ms. Karakter: kedip acak 3–6 detik, anggukan halus saat mendengarkan. **Hormati `prefers-reduced-motion`** (tanpa sapuan dan anggukan, status tetap lewat teks).

## 10. Ikonografi dan visual
Lucide 20 px, stroke 1,75. Logo: kotak bulat navy dengan glif sinkron (panah melingkar) berwarna Sky. Ilustrasi landing menggunakan maskot resmi INTERNSYNC (burung hantu matte clay 3D berkacamata bundar Sky Blue dan stabilo Sky Blue dalam 6 pose seragam di `apps/web/public/images/mascot/`, terkunci pada palet resmi Navy/Blue/Sky/Cloud/White) serta tangkapan layar asli produk; tanpa foto stok. Karakter penguji Ruang Latihan: lihat `07`.

## 11. Teks antarmuka (bahasa Indonesia)
Nada: tenang, jelas, sapaan "kamu", kalimat pendek, tanpa jargon AI. Tanggal "20 Nov 2026". Desimal koma ("3,45"). Contoh:
| Situasi | Teks |
|---|---|
| Bidang tidak ada | "Belum disebutkan di lowongan" |
| Keyakinan rendah | "Kami kurang yakin soal bagian ini. Cek dan perbaiki bila perlu." |
| Tautan gagal | "Lowongan ini tidak bisa dibuka. Tempel teksnya saja, ya." |
| AI gagal | "Pembacaan otomatis sedang bermasalah. Kamu bisa mengisi manual dulu." |
| Batas biaya | "Pembacaan otomatis penuh untuk hari ini. Coba lagi besok, atau isi manual." |
| Kelayakan | "Hampir memenuhi: 1 hal perlu disiapkan" |
| Disclaimer | "Hasil ini alat bantu. Aturan resmi perusahaan dan kampusmu tetap yang berlaku." |
| Panduan ditempel | "Dari panduan yang kamu tempel" |
Status: `ditemukan`, `periksa`, `belum disebutkan`; kelayakan: `Memenuhi`, `Belum memenuhi`, `Perlu dicek`.

## 12. Aksesibilitas (target WCAG 2.2 AA)
Status tidak hanya warna; kontras sesuai tabel; fokus terlihat (`--focus`); semua alur bisa dengan keyboard (termasuk papan tanpa seret); `aria-live` untuk hasil ekstraksi dan status sesi latihan; label formulir; target ≥ 44 px; tahan zoom teks 200%; `prefers-reduced-motion`; teks alternatif untuk karakter ("Karakter penguji virtual, status: mendengarkan"); transkrip tersedia untuk semua audio.

## 13. Kinerja UI
LCP ≤ 2,5 s; JS awal minimal (muat Three.js hanya di rute latihan dengan `dynamic import`); gambar dioptimalkan; font subset; skeleton untuk setiap panggilan engine.

## 14. Checklist peninjauan desain
Token saja, tanpa warna tambahan · setiap layar punya empat keadaan · status = ikon + teks · satu aksi utama per layar · mobile diuji di 360 px · tidak ada daftar larangan §2 yang terlanggar · teks antarmuka sesuai §11.
