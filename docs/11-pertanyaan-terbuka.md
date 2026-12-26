# 11 — Pertanyaan Terbuka dan Titik Lemah (untuk dibrainstorm)

Setiap butir punya **Default** yang boleh dipakai agen agar kerja tetap jalan. Tim memutuskan lewat diskusi; catat hasilnya sebagai ADR di `docs/adr/`. Kolom "Blokir" menunjukkan fase yang terdampak.

## A. Titik lemah strategis (harus punya jawaban di proposal)
| # | Pertanyaan | Mengapa penting | Opsi | Default |
|---|---|---|---|---|
| A1 | "Kenapa tidak pakai chatbot umum saja?" | Juri pasti bertanya | Jawaban berbasis bukti: hasil konsisten dan bisa diaudit, kutipan sumber, kelayakan deterministik, pelacakan tenggat, privasi (profil tak dikirim ke AI) | **Tambahkan kelompok pembanding "chatbot umum" di uji pengguna** (waktu, kesalahan, kepuasan) dan laporkan jujur |
| A2 | Kebaruan di tengah banyak platform serupa | KI menilai keunikan dan kekhususan | Sudut: kelayakan yang dapat dijelaskan + kutipan + peta persiapan pribadi + Ruang Latihan lokal berbahasa Indonesia | Tulis tabel pembanding bersumber di Bab 2 |
| A3 | Tanpa kampus, bagaimana menjamin akurasi aturan kampus? | Risiko klaim berlebihan | Tidak menjamin: label "dari panduan yang kamu tempel", disclaimer | Pakai Default |
| A4 | Potensi produk/hilirisasi tanpa kampus (bobot 10) | Perlu narasi dampak ekonomi | Gratis untuk mahasiswa + paket premium Ruang Latihan; kemitraan opsional kelak; sponsor | **Putuskan sebelum proposal final** |
| A5 | Risiko cakupan (MVP + Latihan 3D) untuk skema KI | Produk harus berfungsi saat seleksi | Potong Latihan tahap 2–3 bila mepet | Inti F0–F6 wajib; Latihan tahap 1 bila sempat |

## B. Produk dan alur
| # | Pertanyaan | Opsi | Default | Blokir |
|---|---|---|---|---|
| B1 | Input utama: teks atau poster? Lowongan mahasiswa sering berupa gambar di Instagram | Naikkan poster ke wajib; uji di Fase 3 | Poster = SHOULD, tetapi uji dini model multimodal pada 20 poster | F3 |
| B2 | Tautan Instagram/LinkedIn butuh login | Minta tempel teks/poster; jangan coba menembus login | Pesan ramah | F3 |
| B3 | Mode tamu menyimpan hasil? | Tidak / sesi saja | **Diputuskan (ADR 0005):** tiket JWT stateless di browser, 60 menit; tamu tidak menulis baris DB | F3 |
| B4 | Cache ekstraksi anonim lintas pengguna? | Per pengguna / anonim berdasarkan hash | **Diputuskan (ADR 0005):** per pengguna (`user_id + text_hash`); tamu tanpa cache | F3 |
| B5 | Panduan kampus: teks saja atau juga PDF? | Teks MVP; PDF kemudian | Teks | F5 |
| B6 | Cakupan pengguna: S1 saja atau D3/D4? Lowongan bahasa Inggris? | Semua jenjang, Indonesia dan Inggris | Semua jenjang | F3 |
| B7 | Perlu mode gelap? | Tidak (palet tetap) | Tidak di MVP | F2 |
| B8 | Pilihan jurusan: teks bebas atau daftar? | Teks bebas + saran taksonomi | Teks bebas + saran | F1 |

## C. Teknis
| # | Pertanyaan | Opsi | Default | Blokir |
|---|---|---|---|---|
| C1 | Penyedia dan model LLM, anggaran API | 2–3 kandidat multimodal; pilih lewat golden set | **Diputuskan baseline awal (ADR 0011):** Google Gemini OpenAI-compatible + `LLM_MODEL_EXTRACT=gemini-3.5-flash-lite` (`core_f1=0,9105`, halusinasi `0%`, `$0,0034`/ekstraksi pada seed v0 n=20; batas harian `$2`); verifikasi ulang setelah ekspansi 7.3 | F3, F7 |
| C2 | Hosting API | Fly.io `sin` / Render Singapura / Railway | Fly.io `sin` | F9 |
| C3 | Metode masuk | Magic link / Google / keduanya | Magic link | F1 |
| C4 | Pengingat: pg_cron+pg_net atau GitHub Actions terjadwal | Keduanya valid | pg_cron | F5 |
| C5 | Penyedia email | Resend / Brevo | Resend, domain pengirim perlu diatur | F5 |
| C6 | OCR vs multimodal untuk poster | Uji 50 poster | Multimodal bila F1 lebih baik dan biaya wajar | F3/F7 |
| C7 | Embedding keterampilan: perlu? | Mulai alias saja; embedding bila perlu | **Diputuskan (ADR 0012):** MVP tetap `alias-only` (`embedding.enabled=false`, Precision 100%, 0 ms, tanpa beban PyTorch/ONNX); `MiniLM-L12-v2 @ 0.74` siap diaktifkan lewat `USE_EMBEDDINGS=1` bila runtime ONNX lokal dipasang | F4 |
| C8 | Jalur B (NER) perlu dilanjutkan bila Jalur A sudah baik? | Ya sebagai bukti rekayasa; atau berhenti | Lanjut bila waktu ada, jika tidak catat sebagai pengembangan lanjutan | F7 |
| C9 | ORM server: SQLAlchemy atau supabase-py? | SQLAlchemy async | SQLAlchemy | F0 |
| C10 | Pembatas laju multi-worker (3.8): penyimpanan memori atau Redis? | Memori (satu proses) / Redis via `RATE_LIMIT_STORAGE_URI` | Memori di dev; **produksi wajib Redis** (ADR 0009) — penghitung slot tamu 5/jam/IP di `GuestTickets` masih di memori dan hanya akurat satu proses | F9 |
| C11 | Port lokal Supabase bentrok dengan rentang port Windows yang dikecualikan (54293–54392)? | Remap port di `supabase/config.jsonc` (tidak di-commit) atau jalankan `net stop winnat` sebagai admin | Remap sementara saat dev lokal; CI tidak terpengaruh | — |
| C12 | Tiket tamu stateless bisa dikonfirmasi lebih dari sekali (replay) karena `jti` tidak dikonsumsi; ID tiket disimpan di mana? | Catat `jti` terpakai (tabel/Redis) / terima duplikat / batasi waktu | Terima duplikat dulu; catat `jti` bila penyalahgunaan terlihat (ADR 0005 tidak menyebut konsumsi `jti`) | F3 |
| C13 | E2E web memakai MSW atau API lokal nyata? | MSW (cepat, tanpa DB) / API lokal + Supabase | API lokal nyata untuk alur 3.10; MSW ditunda sampai ada kebutuhan komponen yang lebih banyak | F3 |
| C14 | Arti "semester akhir" pada `check_semester`: profil tidak punya kolom `semester_akhir` | Tambah kolom/pertanyaan di UI / pakai panjang studi default 8 + saklar `final_year` | `Profile.semester_akhir=8` dan `final_year` (dari saklar "tingkat akhir" nanti); sesuaikan bila UI menambah field | F4 |
| C15 | Model embedding keterampilan (4.3): `multilingual-e5-small` vs `paraphrase-multilingual-MiniLM-L12-v2` | Uji pada pasangan berlabel, pilih lewat golden set | **Diputuskan (ADR 0012):** pilih `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` ambang `0.74` (`P=0.9722`, `F1=0.8140`, Hard-Neg FP `1/30` vs `e5-small @ 0.82` dengan `29/30` Hard-Neg FP); disimpan di `schema/weights.yaml` dengan `USE_EMBEDDINGS` mati bawaan | F7 |
| C16 | Arti `documents_owned` kosong: wizard onboarding menyimpan `[]` bila langkah dokumen dilewati | Anggap "belum diisi" (`unknown`) / anggap eksplisit tidak punya (`fail`) | Profil ada + `[]` = eksplisit tidak punya (`fail`); tanpa baris profil = `unknown`; `null` = `unknown`. Ubah bila onboarding menambah status "belum tahu" | F4.6 |
| C17 | Regenerasi peta: tugas berstatus `doing` (sedang dikerjakan) atau `todo` yang sudah disunting pengguna | Pertahankan semua baris yang ada (kecuali yang kuncinya hilang) / hanya `user` + `done` seperti spesifikasi | Ikut `03` §6: hanya `source='user'` dan `status='done'` yang dipertahankan; `doing` direset ke `todo` saat regenerasi. Ubah bila pengguna merasa kehilangan progres | F5.3 |
| C18 | Pindah status papan: apakah boleh melompati kolom (mis. `saved` → `applied`)? | Hanya satu langkah maju seperti diagram `13` D10 / boleh lompat maju | Satu langkah maju; `withdrawn` dari status mana pun sebelum `result`. Berlaku di klien (`canMove`) dan trigger DB. Bila pengguna sering melamar langsung tanpa tahap persiapan, longgarkan aturan ini | F5.5 |
| C19 | Gerbang “Simpan transkrip latihan” (6.1): belum ada kode Latihan sampai Fase 8 | Bangun gerbang API bersama `POST /v1/practice/sessions` / `/turns` (8.1) / tunda ke Fase 8 secara keseluruhan | **Selesai (8.1):** `PracticeService` menegakkan gerbang ganda (`store_transcript=true` di request **dan** baris `consents` terbaru `store_practice_transcript` bernilai `granted=true`); bila mati, 0 baris ditulis ke `practice_turns` dan state memori langsung dihapus pada `/finish` (diuji unit & integrasi) | F8.1 |
| C20 | Kontak privasi resmi (6.2): belum ada alamat email/domain produk | Sediakan `privasi@…` di domain sendiri / pakai isu repositori publik sebagai kanal sementara | Sementara `/privasi` mengarah ke isu `github.com/YogUNI/internsync/issues`; ganti dengan alamat resmi sebelum rilis publik dan perbarui versi kebijakan bila isinya berubah | F9 |
| C21 | Token akses sesudah akun dihapus (6.4): JWT stateless tetap lolos verifikasi sampai kedaluwarsa (≤ 1 jam) walau baris `auth.users` sudah hilang | Tolak token bila pengguna tidak ada (`auth_user` per request) / biarkan sampai kedaluwarsa | Biarkan: sesi GoTrue ikut terhapus (refresh mati), semua baris sudah di-cascade, dan endpoint `/me` hanya melihat data kosong; akses tulis gagal karena FK. Tambah pemeriksaan bila perlu dicabut seketika | F9 |
| C22 | CSP `script-src` di web (6.5): `next.config.ts` memakai `'unsafe-inline'` agar halaman statis/PPR (`cacheComponents: true`) tetap berjalan | Tetap `'unsafe-inline'` di `next.config.ts` dengan direktif lain ketat (`frame-ancestors 'none'`, `object-src 'none'`, `connect-src` terbatas, tanpa `'unsafe-eval'` di produksi) / pindah ke nonce per-request di `proxy.ts` (memaksa SSR dinamis) | Pakai `next.config.ts` + `'unsafe-inline'` selama MVP agar prerender statis tetap cepat; pertimbangkan nonce CSP di Fase 9 jika audit keamanan mewajibkannya | F9 |
| C23 | Ukuran awal `eval/golden/golden.jsonl` di Fase 7.1 sebelum pengumpulan 100–150 lowongan publik berlabel ganda di 7.3 | Tunggu 7.3 selesai baru menulis golden set / sediakan seed v0 (20 lowongan berlabel manual beragam, tanpa pra-label LLM, terkunci di `GOLDEN.sha256`) agar 7.1 dan harness `make eval-smoke` (7.2) bisa langsung diverifikasi | Pakai seed v0 (20 lowongan dari 20 organisasi berbeda, 4 format, 3 bahasa) di 7.1–7.2; perluas ke 100–150 lowongan publik berlabel ganda (Cohen's kappa ≥ 0,7) di 7.3 dengan ADR pembaruan `GOLDEN.sha256` | F7.3 |
| C24 | Penyimpanan konteks sesi latihan sementara saat `store_practice_transcript=false` (8.1): disimpan di memori proses (`PracticeService._runtime`, TTL 2 jam, dihapus saat `/finish`) | Memori proses (1 worker) / Redis ephemeral TTL 2 jam | Memori proses untuk MVP single-worker; saat multi-worker di produksi (Fase 9, selaras C10) pindahkan state sementara ke Redis ber-TTL agar sesi tidak terputus antar-worker tanpa menulis ke Postgres | F9 |

## D. Ruang Latihan
| # | Pertanyaan | Opsi | Default |
|---|---|---|---|
| D1 | ASR | Web Speech API / ASR server (faster-whisper atau API) | Web Speech untuk tahap 1; ukur WER |
| D2 | TTS | Browser / cloud id-ID | Browser tahap 1, cloud tahap 2 |
| D3 | Sumber dan lisensi model VRM; tingkat realisme | VRoid Studio / model berlisensi | VRoid Studio semi-realistis; tulis ADR lisensi |
| D4 | Perlu reaksi adaptif (tahap 3)? | Ya/tidak | Opsional, setelah tahap 2 stabil |
| D5 | Penyimpanan transkrip | Tidak / opsional | Tidak, opsional dengan persetujuan |
| D6 | Dukungan browser | Chrome/Edge saja / luas | Chrome/Edge; sisanya mode ketik |

## E. Hukum, administrasi, dan PKM
| # | Pertanyaan | Default |
|---|---|---|
| E1 | Kebijakan privasi dan kepatuhan UU PDP: konsultasi siapa? | Dosen pendamping; tinjau sebelum rilis publik |
| E2 | Ketentuan situs sumber lowongan untuk golden set | Hanya data publik, simpan tautan, patuhi ToS |
| E3 | Dosen pendamping (NUPTK, kuota 10 tim) | **[WAJIB DIISI]** |
| E4 | Tanggal batas unggah internal dan eksternal; tanggal keputusan KI atau turun ke KC | **[WAJIB DIISI]** |
| E5 | Tafsir "pelaksanaan luring" untuk produk software, format bukti logbook | Tanyakan dosen pendamping dan panitia |
| E6 | Nama produk dan judul proposal (maks 20 kata, tanpa akronim tidak baku) | "INTERNSYNC" sebagai nama produk; cek bentrok merek |
| E7 | Anggota ke-5 dan pembagian peran final | Tim 4 orang cukup (3–5) |
| E8 | Satu mahasiswa hanya satu proposal PKM | Pastikan seluruh anggota tidak terdaftar di proposal lain |

## F. Cara menjawab
Untuk tiap butir: diskusikan 15 menit, putuskan, tulis ADR 5 baris (konteks, opsi, keputusan, alasan, tanggal), perbarui dokumen terkait. Agen tidak boleh memutuskan butir kategori A dan E sendiri.
