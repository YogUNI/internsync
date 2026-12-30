# ADR 0017 — Auto-Portfolio Builder (`/portofolio`, Web Publik `/p/[slug]`, Export PDF & PPTX)

- **Tanggal:** 2026-12-29 *(diperluas 2026-12-30 untuk Arsitektur Modular & Chatbot Co-Designer)*
- **Status:** Diterima (G3.1–G3.3 selesai; G3.4A–G3.5 terencana)
- **Tingkat Perubahan (`docs/14`):** Tingkat B/C (Fitur baru, rute publik baru, kebijakan privasi opt-in)
- **Terkait:** Aturan Emas #1, #3 & #6 (`AGENTS.md`), `docs/06-ui-ux-desain.md`, `docs/08-keamanan-privasi.md`, `docs/16-pematangan-engine-dan-produk.md` Batch G3, `docs/17-arsitektur-modular-portfolio-dan-codesigner.md`

## Konteks
Selain kesulitan membaca syarat lowongan dan berlatih wawancara, hambatan terbesar kedua mahasiswa Indonesia saat melamar magang adalah belum memiliki portofolio rapi untuk dilampirkan. INTERNSYNC sudah menyimpan profil, pengalaman, proyek, keterampilan, serta hasil pembacaan CV PDF lokal mahasiswa (`ADR 0014`), sehingga data tersebut dapat langsung dimanfaatkan untuk menyusun portofolio siap kirim secara otomatis.

## Keputusan
1. **Studio Builder Internal (`/portofolio`) + Auto-Fill Lokal:** mahasiswa dapat mengisi draf portofolio 1-klik dari data Profil & CV mereka, menambah proyek/bukti karya/tautan (GitHub, Behance, Figma, Google Drive), dan memilih **3 Template Desain Kelas Studio** yang dibangun setelah menganalisis referensi desain portofolio tim.
2. **Rute Web Publik Bermerek INTERNSYNC (`/p/[slug]`):** setiap mahasiswa yang mengaktifkan publikasi mendapatkan tautan bersih `https://<domain-internsync>/p/<slug-nama>` (validasi slug unik, OpenGraph meta tag untuk pratinjau WA/LinkedIn HR).
3. **Privasi Ketat Berbasis Opt-In (Patuh UU PDP & Aturan Emas #3):**
   - Portofolio berstatus **Draft (Privat)** secara bawaan; kebijakan RLS Supabase hanya mengizinkan `SELECT` publik bila `is_published = true`.
   - Data sensitif dari `profiles` (IPK, nomor telepon, email pribadi, dokumen KHS/KTM) **tidak pernah dipublikasikan otomatis**; mahasiswa harus mencentang secara eksplisit kontak/informasi publik yang ingin ditampilkan.
4. **Prioritas Format Ekspor Bertahap (Anti-Nanggung):**
   - **Tahap Utama (G3.3):** Web Publik `/p/[slug]` + **Export PDF Vektor 1-Klik** berbasis *print-first layout* khusus per template (teks tajam dapat diseleksi HR, tautan proyek dapat diklik, tanpa dependensi server berat).
   - **Tahap Kustomisasi Modular & Chatbot Co-Designer (G3.4A–G3.4D, dirinci di `docs/17`):** alih-alih kanvas X/Y bebas atau HTML mentah dari LLM yang rentan rusak/XSS, mahasiswa mengustomisasi **Navbar (4 gaya), Hero (4 gaya), Pasangan Font (4 gaya), Proyek (4 gaya), Footer (3 gaya), Urutan Section, dan Blok Foto/Cerita Bebas** lewat kontrak token terketik `layout_config` + `custom_blocks` (`jsonb`), serta dapat berdiskusi/meminta perubahan gaya secara real-time melalui **Asisten Chatbot INTERNSYNC (Intent #16 `customize_portfolio`, 100% lokal + Undo 1-klik, 0 PII keluar)**.
   - **Tahap Lanjutan (G3.5):** **Export PPTX per slide** dikerjakan sebagai penutup G3 setelah Modular Studio & PDF matang, dengan batas teks ketat per slot slide (memakai `pptxgenjs` yang dicatat lewat ADR 0018 sesuai Aturan Emas #6).
5. **Isolasi Tema Portofolio:** warna khusus 3 template portofolio didefinisikan terstruktur sebagai CSS custom properties dalam berkas terisolasi (`design/portfolio-themes.css`) agar sistem token inti aplikasi INTERNSYNC (`design/tokens.css` & `check:tokens`) tetap 100% bersih.

## Konsekuensi
- Melengkapi siklus penuh produk INTERNSYNC dari hulu ke hilir: *Profil/CV → Auto-Portfolio → Eksplor & Bedah Lowongan → Kelayakan → Peta & Papan → Ruang Latihan 3D*.
- Memerlukan migrasi tabel `portfolios` dengan RLS publik terbatas pada baris `is_published = true` di Batch G3.1.
