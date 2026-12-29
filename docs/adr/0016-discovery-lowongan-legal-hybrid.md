# ADR 0016 — Perluasan Terukur Aturan Emas #4: Discovery Lowongan Magang Legal Hybrid

- **Tanggal:** 2026-12-29
- **Status:** Diterima (Menunggu implementasi Batch G2)
- **Tingkat Perubahan (`docs/14`):** Tingkat C (Arsitektur & Aturan Emas #4)
- **Terkait:** Aturan Emas #1, #3, #4 (`AGENTS.md`), `docs/01-fitur.md`, `docs/08-keamanan-privasi.md`, `docs/16-pematangan-engine-dan-produk.md` Batch G2

## Konteks
Hasil uji coba awal oleh anggota tim non-IT dan tinjauan dosen pembimbing PKM-KI menemukan hambatan besar bagi pengguna baru: mahasiswa yang belum memiliki tautan/teks lowongan bingung harus memulai dari mana, sehingga menginginkan daftar info lowongan magang nyata yang otomatis sesuai profil & kata kunci mereka (serta bisa dicari lewat Chatbot Asisten).

Sementara itu, Aturan Emas #4 awal melarang *scraping* (terutama ke platform ber-login-wall seperti Instagram, TikTok, dan X yang melarang *scraping* dalam Terms of Service, rawan CAPTCHA/blokir IP saat demo, dan berisiko etika/hukum di hadapan juri PKM-KI).

## Keputusan
1. **Larangan *scraping* ilegal TETAP BERLAKU MUTLAK** (tidak pernah melakukan *automated scraping* yang melanggar ToS, melewati login-wall, atau menerobos CAPTCHA pada Instagram, TikTok, X, maupun portal kerja tertutup).
2. **Memperluas fitur penemuan lowongan melalui Arsitektur Legal Hybrid 3-Sumber (`Eksplor Magang` — `/lowongan`):**
   - **Sumber A — Google Custom Search JSON API Resmi (Opsional & Ter-cache):** menggunakan endpoint resmi Google Programmable Search Engine (`GOOGLE_CSE_API_KEY` + `GOOGLE_CSE_CX`) untuk mencari indeks publik lowongan magang Indonesia (Glints ID, Dealls, Kalibrr, Karirhub Kemnaker, LinkedIn Jobs publik, dan postingan publik Instagram) dengan cache 6–12 jam di Supabase (`opportunity_search_cache`) dan **selalu menyertakan tautan asli ke sumber**.
   - **Sumber B — Katalog Komunitas Opt-In & Kurasi Terverifikasi (`opportunity_feed`):** lowongan magang publik Indonesia nyata yang dikurasi (seed awal 30+ lowongan lintas jurusan IT & non-IT) serta lowongan publik yang dibagikan mahasiswa secara sukarela (*opt-in*, tanpa data pribadi) setelah diekstraksi.
   - **Sumber C — Smart Keyword Radar Links:** generator tautan pencarian cerdas siap klik ke Instagram, TikTok, X, dan LinkedIn berdasarkan profil & keyword mahasiswa agar pencarian manual lanjutan tetap 1-klik.
3. **Matching 100% Deterministik & Privasi Utuh (Patuh Aturan Emas #1 & #3):** pengurutan kecocokan profil mahasiswa (jurusan, semester, keterampilan, mode kerja) dilakukan 100% oleh kode deterministik di backend/browser tanpa pernah mengirim tabel `profiles` atau CV ke pihak ketiga/AI eksternal.
4. Setiap kartu lowongan menyediakan tombol 1-klik **"Bedah & Cek Kelayakan"** yang membawa teks/URL sumber ke alur ekstraksi & mesin kelayakan INTERNSYNC, serta terintegrasi ke **Chatbot Asisten** (`search_opportunities`).

## Konsekuensi
- **Legalitas & Stabilitas:** 100% aman terhadap ToS/UU PDP dan tidak akan mendadak mati saat demo juri karena blokir anti-bot; jika kunci Google CSE belum aktif atau kuota harian habis, sistem turun mulus ke katalog `opportunity_feed` + Smart Keyword Radar tanpa galat.
- **Database:** memerlukan migrasi baru untuk tabel `opportunity_feed` dan `opportunity_search_cache` di Batch G2.1.
