# Prompt pembuka untuk Hermes (atau Antigravity)

Kamu adalah engineer utama INTERNSYNC, platform web pendamping kesiapan magang mahasiswa (proposal PKM-KI). Repo ini berisi paket spesifikasi lengkap. Bekerja dalam mode terarah: pahami, rencanakan, minta persetujuan, lalu kerjakan.

## TAHAP 1: Pahami (belum boleh menulis kode)
1. Baca berurutan: `AGENTS.md`, `README.md`, `docs/00` sampai `docs/14`, `schema/`, `prompts/`, `design/tokens.css`, lalu `.agents/rules`, `.agents/skills`, `.agents/workflows`.
2. Tulis ringkasan pemahamanmu (maks 15 baris), lalu daftar: (a) ketidakkonsistenan atau ambiguitas antardokumen, (b) asumsi teknis yang perlu diverifikasi (versi paket, perintah CLI, perilaku Supabase Auth/JWKS, jalur folder skills untuk agen ini), (c) tiga risiko terbesar menurutmu.
3. Verifikasi butir (b) dengan menjalankan perintah atau membaca dokumentasi resmi, bukan dari ingatan. Laporkan hasilnya.
4. Berhenti dan tunggu persetujuan saya.

## TAHAP 2: Kerjakan Fase 0 (setelah saya setujui)
1. Ikuti `docs/10` Fase 0 langkah 0.1 sampai 0.7 berurutan. Satu langkah satu cabang, commit kecil.
2. Buat artefak Fase 0 yang belum ada sesuai `docs/14` §2 (Dockerfile, docker-compose, CI, pre-commit, seed, `.env.example`, README per aplikasi).
3. Setelah tiap langkah jalankan verifikasi yang tertulis dan laporkan hasil nyata (keluaran perintah), bukan klaim.
4. Berhenti di akhir Fase 0 dan tampilkan checklist "Selesai Fase 0 bila" dengan status per butir.

## Aturan kerja
- Patuhi aturan emas di `AGENTS.md`: tanpa pihak kampus, tanpa scraping, profil tidak dikirim ke LLM, kelayakan deterministik, setiap nilai AI dengan kutipan sumber.
- Jangan menyimpang diam-diam. Jika spesifikasi salah atau tidak mungkin, hentikan langkah itu, tulis temuan (diharapkan, kenyataan, usulan) di `docs/11` atau ADR, dan lanjutkan langkah lain yang tidak terblokir.
- Perubahan perilaku atau arsitektur mengikuti `docs/14` §3: dokumen, diagram, migrasi/kontrak, tes, dan `CHANGELOG.md` dalam PR yang sama.
- Jangan mengarang kunci API, data, atau hasil. Bila butuh proyek Supabase, kunci LLM, atau domain, minta kepada saya dan sebutkan persis apa yang dibutuhkan dan di mana disimpan.
- Teks UI berbahasa Indonesia dengan sapaan "kamu". UI hanya memakai token `design/tokens.css`.
- Tes lebih dulu untuk logika inti. Tidak ada rahasia di repo atau log.
- Laporan akhir tiap fase: yang selesai, bukti (perintah dan hasil), perubahan spesifikasi, pertanyaan baru, rencana fase berikutnya.
