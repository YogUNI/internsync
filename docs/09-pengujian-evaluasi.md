# 09 — Pengujian dan Evaluasi

## 1. Piramida
| Lapisan | Alat | Cakupan |
|---|---|---|
| Unit | pytest, Vitest | normalizer, Tier 1, mesin kelayakan, pembangkit tugas, mesin status latihan, aturan reaksi |
| Integrasi | pytest + Supabase lokal | API + database, RLS, kontrak skema |
| Komponen | Testing Library | `EvidenceText`, `FieldCard`, `CriterionRow`, `TaskItem`, `KanbanBoard` |
| E2E | Playwright | tempel → tinjau → kelayakan → peta → papan; tamu vs masuk; hapus akun |
| Aksesibilitas | axe-core (di E2E) | halaman utama, nol pelanggaran kritis |
| Kinerja | Lighthouse CI | LCP ≤ 2,5 s, skor aksesibilitas ≥ 95 |
| Keamanan | tes SSRF, RLS, rate limit | daftar `08` §6 |
| Evaluasi AI | `eval/harness.py` | golden set |

## 2. Kasus uji wajib (ringkas)
**Normalizer/Tier 1:** variasi "semester 5 ke atas / min. semester V / minimal sem 5"; IPK "3,00 / 3.0 / ≥3"; "tanpa batas IPK"; tanggal "20 Nov / 20 November 2026 / 20/11/26 / 20-11"; rentang semester; durasi; dokumen alias.
**Kelayakan:** semua kasus tepi di `03` §4; profil kosong → `perlu_verifikasi`; deterministik (input sama → keluaran sama).
**Pembangkit tugas:** tenggat dan lead time; tugas lewat tanggal ditandai mendesak; tidak ada duplikat saat regenerasi.
**Kegagalan:** tautan gagal, AI timeout, skema tidak valid dua kali, kutipan tidak ada, anggaran habis, DB gagal → respons sesuai daftar di `13` (diagram kegagalan).
**RLS:** untuk tiap tabel, pengguna B tidak bisa `select/insert/update/delete` baris pengguna A.
**Pengingat:** satu email per (aplikasi, jenis); tidak terkirim ganda.

## 3. Golden set dan pelabelan
- 100–150 lowongan berlabel; tidak pernah dipakai melatih; pembagian per organisasi; berkas dikunci dengan hash.
- Dua pelabel terpisah, selisih diselesaikan (adjudikasi), kesepakatan (Cohen's kappa) dihitung; target awal ≥ 0,7.
- Keragaman: bidang, jenis organisasi, format (paragraf, daftar, poster, tabel), bahasa (id, en, campuran).
- Pedoman: label teks persis; tidak ada → `tidak_disebutkan`; ambigu → `ambigu`.
- Data latih terpisah (500–1.000+), boleh pra-label LLM lalu koreksi manusia; golden set tidak boleh pra-label LLM.

## 4. Metrik dan target awal (hipotesis)
| Metrik | Definisi | Target |
|---|---|---|
| F1 bidang inti | F1 per bidang (semester, jurusan, IPK, tenggat, dokumen) | ≥ 0,85 |
| Kecocokan persis | nilai ternormalisasi sama dengan label | dilaporkan |
| Halusinasi | nilai terisi tanpa kutipan valid di sumber | < 5% |
| Koreksi pengguna | % bidang yang diubah saat tinjau | dilaporkan |
| Latensi | p50/p95 ekstraksi teks | p50 ≤ 6 dtk, p95 ≤ 10 dtk |
| Biaya | USD per ekstraksi | dilaporkan |
| Kelayakan vs pakar | akurasi dan kappa pada 50–100 pasangan profil–lowongan | dilaporkan |
| SUS | skala kegunaan sistem | ≥ 68 |
Semua target dapat disetel; yang dilaporkan di proposal adalah **hasil nyata**.

## 5. Harness evaluasi
`eval/harness.py`: memuat golden set, menjalankan pipeline versi tertentu, membandingkan dengan label, menulis `eval/reports/<pipeline_version>.json` dan `.md` (tabel F1 per bidang, halusinasi, koreksi, biaya, latensi, kasus gagal terkelompok: OCR buruk, tabel, bahasa campuran). Argumen: `--set golden|smoke`, `--tiers rules,ner,llm`, `--seed`.
**Ablasi:** aturan saja, NER saja, LLM saja, cascade → satu tabel perbandingan (untuk proposal).
**CI:** set smoke (~20 lowongan) berjalan di setiap PR; regresi melewati ambang menggagalkan build.

## 6. Evaluasi kelayakan
50–100 pasangan profil–lowongan (sintetis dan nyata dengan persetujuan); dua pakar (dosen/praktisi) memberi putusan; laporkan akurasi, kappa, serta precision dan recall untuk `belum_layak` (salah menolak yang layak lebih merugikan).

## 7. Uji pengguna (bukti PKM-KI)
- 30–50 mahasiswa. Tugas: siapkan satu lamaran dari lowongan nyata, dengan cara biasa vs dengan INTERNSYNC (urutan diacak atau kelompok pembanding).
- Ukur: waktu selesai, jumlah kesalahan administrasi, skor SUS, kepuasan, dan (bila Ruang Latihan) SUS fitur.
- Persetujuan tertulis, data dianonimkan, tanpa imbalan dari dana PKM, tangkapan layar bertanggal.
- Simpan semua di `evidence/` (laporan, tangkapan layar, log) untuk Dokumen Teknis Produk dan logbook.

## 8. Definisi selesai tiap rilis
Tes hijau; golden set dijalankan dan laporannya diarsipkan; aksesibilitas tanpa pelanggaran kritis; RLS dan SSRF teruji; dokumen terdampak diperbarui.
