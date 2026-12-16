# AGENTS.md — INTERNSYNC

## Produk dalam tiga kalimat
INTERNSYNC membantu mahasiswa Indonesia menyiapkan lamaran magang: menempel lowongan, sistem membaca syaratnya (ekstraksi AI), memeriksa kelayakan mahasiswa (aturan deterministik), lalu menyusun peta persiapan pribadi dan papan lamaran. Hanya mahasiswa pengguna produk; tidak ada pihak kampus atau fakultas di dalam sistem. Fitur tambahan: Ruang Latihan interview dengan penguji virtual berkarakter.

## Aturan emas (tidak boleh dilanggar)
1. Keputusan kelayakan dihitung kode deterministik, bukan LLM. LLM hanya membaca teks (ekstraksi) dan menjadi lawan bicara di Ruang Latihan.
2. Bidang yang tidak ada di lowongan bernilai `tidak_disebutkan`. Jangan menebak. Setiap nilai hasil AI membawa kutipan bukti dari sumber.
3. Profil pengguna tidak pernah dikirim ke penyedia AI. Hanya teks lowongan (dan teks jawaban latihan atas pilihan pengguna).
4. Tidak ada scraping. Lowongan selalu dibawa pengguna.
5. Tidak ada klaim performa tanpa angka dari golden set (`docs/09`).
6. Teknologi hanya yang sudah dikenal dan teruji. Tambah dependensi baru hanya dengan catatan keputusan (`docs/adr/`).
7. Rekaman suara tidak disimpan secara bawaan.

## Peta repo (target)
`apps/web` Next.js · `apps/api` FastAPI · `packages/ai` pipeline AI · `ml/` pelatihan (tidak masuk produksi) · `eval/` harness dan laporan · `supabase/` migrasi dan konfigurasi · `docs/` spesifikasi · `design/` token dan referensi UI · `.agents/` rules, skills, workflows.

## Perintah
`pnpm install` · `pnpm --filter web dev` · `pnpm --filter web test` · `pnpm --filter web lint` · `pnpm --filter web typecheck` · `cd apps/api && uv run uvicorn app.main:app --reload` · `cd apps/api && uv run pytest` · `cd packages/ai && uv run pytest` · `npx supabase@3.6.0 start` · `npx supabase@3.6.0 db reset` · `docker compose up --build api` · `pre-commit run --all-files` · `make eval-smoke` (aktif di Fase 7).

## Cara bekerja
- Baca `docs/10-rencana-eksekusi.md`; kerjakan satu langkah, satu cabang, satu PR kecil. Tulis tes lebih dulu untuk logika inti.
- Baca dokumen spesifikasi terkait sebelum menulis kode. Jangan mengubah di luar lingkup langkah.
- Ambigu: pakai "Default" di dokumen, catat pertanyaan di `docs/11-pertanyaan-terbuka.md`, lanjut.
- Teks antarmuka berbahasa Indonesia, sapaan "kamu", singkat dan jelas. Kode dan komentar teknis boleh berbahasa Inggris.
- Desain mengikuti `docs/06-ui-ux-desain.md` dan `design/tokens.*`. Jangan menambah warna di luar token.

## Definisi selesai
Tes lulus, lint dan type-check bersih, kriteria penerimaan langkah terpenuhi, dokumen yang terdampak diperbarui, tidak ada rahasia atau data pribadi di log atau repo.

## Perubahan spesifikasi
Ikuti `docs/14-protokol-perubahan-dan-celah.md` §3. Spesifikasi boleh berubah, tetapi dokumen, diagram, migrasi/kontrak, tes, dan `CHANGELOG.md` berubah bersama-sama dalam satu PR. Perubahan tingkat C (arsitektur/aturan emas) butuh ADR dan persetujuan ketua tim.
