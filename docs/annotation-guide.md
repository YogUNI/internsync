# Pedoman Pelabelan Golden Set & Validasi Pakar — INTERNSYNC

Dokumen ini menjadi panduan kerja resmi tim (Fase 7.3 & `docs/09` §3, §6) untuk:
1. Mengumpulkan dan melabeli **100–150 lowongan magang publik Indonesia** sebagai **Golden Set** evaluasi ekstraksi AI.
2. Melakukan **validasi mesin kelayakan** melawan 2 pakar (dosen pembimbing karier / praktisi HR) pada **50–100 pasangan profil–lowongan**.

---

## 1. Aturan Emas Pengumpulan Data (Wajib Dipatuhi)
1. **Tanpa scraping:** Semua lowongan diambil secara manual dari sumber publik yang sah (portal karier terbuka, situs perusahaan, pengumuman kampus terbuka, program resmi MSIB/BUMN). Catat `source_ref` (URL/sumber + tanggal salin) dan `org` (nama organisasi).
2. **Golden Set TIDAK boleh dipra-label atau di-generate LLM:** Pelabelan Golden Set harus 100% manual oleh **2 pelabel manusia terpisah** agar tidak terjadi bias sirkular (*circular evaluation*).
3. **Disjoint per organisasi:** Organisasi yang masuk Golden Set (`eval/golden/golden.jsonl`) **tidak boleh** muncul di data latih (`ml/`). Verifikasi selalu dengan `eval/loader.py` (`check_org_disjoint`).
4. **Target keragaman (`n = 100–150`):**
   - **Format:** `daftar` (~35%), `paragraf` (~25%), `poster` (~25% teks salinan poster/gambar untuk `poster_eval.py`), `tabel` (~15%).
   - **Bahasa:** `id` (~55%), `mixed` (~25%), `en` (~20%).
   - **Rumpun bidang:** Komunikasi/PR/Pemasaran, Teknologi/Data/UI-UX, Bisnis/Manajemen/Keuangan/HR, Teknik/Sains, Hukum/Sosial/Desain.

---

## 2. Aturan Pelabelan 17 Bidang (`schema/extraction.schema.json`)

Setiap bidang diisi pasangan `{"value": ..., "status": "ditemukan" | "tidak_disebutkan" | "ambigu"}`:

| # | Bidang | Tipe Nilai | Aturan Pelabelan |
|---|---|---|---|
| 1 | `position` | string | Nama posisi persis seperti ditulis lowongan (mis. `"Public Relations Intern"`). |
| 2 | `company` | string | Nama organisasi/perusahaan penyelenggara. |
| 3 | `field_area` | string | Bidang/divisi bila disebut eksplisit (jangan menebak dari judul). |
| 4 | `location` | string | Kota/kabupaten penempatan (mis. `"Jakarta Selatan"`). |
| 5 | `work_mode` | enum | Hanya `onsite`, `hybrid`, atau `remote`. `WFH`/`daring` → `remote`; `WFO` → `onsite`. |
| 6 | `duration_months` | angka (>0) | Konversi ke bulan (`12 minggu` → `3`, `1 semester` → `6`). Rentang (mis. `3–6 bulan`) → tulis angka minimum `3` dan status `ambigu` bila tidak tegas. |
| 7 | `start_date` | `YYYY-MM-DD` | Hanya jika tanggal mulai jelas. Tanpa tahun → `ambigu`. |
| 8 | `deadline` | `YYYY-MM-DD` | Batas pendaftaran. Tanpa tahun → tanggal terdekat ke depan + status `ambigu`. |
| 9 | `min_semester` | `1..14` atau `"akhir"` | `"minimal semester 5"` / `"semester 5-7"` → `5`; `"mahasiswa tingkat akhir"` / `"final-year"` → `"akhir"`. |
| 10 | `accepted_majors` | daftar string | Daftar jurusan eksplisit. `"Semua jurusan"` → `["semua jurusan"]`. |
| 11 | `min_gpa` | angka `0.0–4.0` | Skala 4,00. `"Tanpa batas IPK"` → `value: null, status: "tidak_disebutkan"`. Skala non-4 (mis. `85/100`) → `value: null, status: "ambigu"`. |
| 12 | `required_documents` | daftar enum | **Hanya dari 8 kunci kanonik:** `cv`, `portofolio`, `transkrip`, `surat_pengantar`, `surat_rekomendasi`, `motivation_letter`, `ktm`, `sertifikat`. **Jangan** masukkan dokumen opsional (`"bila ada"`) atau benefit (`"mendapat sertifikat magang"`). |
| 13 | `required_skills` | daftar string | Keterampilan yang diwajibkan. |
| 14 | `preferred_skills` | daftar string | Keterampilan nilai tambah / `diutamakan` / `preferred`. |
| 15 | `program_type` | enum | Hanya `mandiri`, `wajib_kuliah` (KP/MBKM/konversi SKS), `program_resmi` (MSIB/Magenta BUMN/graduate program), atau `tidak_jelas`. |
| 16 | `benefits` | daftar string | Uang saku, sertifikat magang, mentoring, konversi SKS, dll. |
| 17 | `contact` | string | Email, nomor WA/telepon, atau tautan lamaran yang tertera di teks. |

**Aturan Status:**
- `ditemukan`: tertulis eksplisit dan jelas di teks (`value` wajib non-null).
- `tidak_disebutkan`: sama sekali tidak disebut di teks (`value` wajib `null`). **Jangan menebak.**
- `ambigu`: disebut tetapi tidak lengkap/bertentangan (mis. tanggal tanpa tahun, skala IPK bukan 4,00, syarat bertentangan di dua paragraf).

---

## 3. Tiga Contoh Benar vs Salah

### Contoh 1 — Dokumen Opsional & Benefit Sertifikat
Teks: *"Kirim CV, Portofolio (opsional), dan Transkrip. Benefit: uang saku & sertifikat magang."*
- **BENAR:** `required_documents = {"value": ["cv", "transkrip"], "status": "ditemukan"}`, `benefits = {"value": ["uang saku", "sertifikat magang"], "status": "ditemukan"}`.
- **SALAH:** memasukkan `portofolio` (karena opsional) atau `sertifikat` (karena itu benefit, bukan syarat berkas).

### Contoh 2 — Mahasiswa Tingkat Akhir & Skala IPK Non-4
Teks: *"Terbuka untuk final-year student Teknik Informatika dengan nilai rata-rata minimal 85/100."*
- **BENAR:** `min_semester = {"value": "akhir", "status": "ditemukan"}`, `min_gpa = {"value": null, "status": "ambigu"}`.
- **SALAH:** mengonversi sendiri `85/100` menjadi `3.40` (melanggar larangan menebak) atau mengisi `min_semester = 7`.

### Contoh 3 — Rentang Semester & Bidang Tidak Disebutkan
Teks: *"Dibuka lowongan UI/UX Intern untuk mahasiswa semester 5–7. Lokasi tidak tercantum."*
- **BENAR:** `min_semester = {"value": 5, "status": "ditemukan"}`, `location = {"value": null, "status": "tidak_disebutkan"}`, `work_mode = {"value": null, "status": "tidak_disebutkan"}`.
- **SALAH:** mengisi `work_mode = "remote"` hanya karena posisi UI/UX biasanya bisa remote.

---

## 4. Alur Pelabelan Ganda, Cohen's Kappa & Penguncian
1. Salin `eval/templates/annotation_template.csv` ke Google Sheets untuk **Pelabel A** dan **Pelabel B** secara terpisah (tidak saling melihat jawaban).
2. Ekspor kedua sheet ke CSV lalu ubah ke JSONL:
   ```bash
   cd eval
   uv run python inter_annotator.py --from-csv pelabel_a.csv --out /tmp/a.jsonl
   uv run python inter_annotator.py --from-csv pelabel_b.csv --out /tmp/b.jsonl
   ```
3. Hitung **Cohen's kappa** & daftar selisih adjudikasi:
   ```bash
   uv run python inter_annotator.py --compare /tmp/a.jsonl /tmp/b.jsonl --out reports/iaa-golden-v1.md --min-kappa 0.70
   ```
4. Selesaikan seluruh baris selisih lewat diskusi adjudikasi bersama (catat keputusan di logbook Simbelmawa).
5. Validasi & kunci Golden Set baru (wajib buat ADR di `docs/adr/` sebelum mengganti `GOLDEN.sha256`):
   ```bash
   uv run python loader.py --check
   uv run python loader.py --write-lock
   ```

---

## 5. Protokol Validasi Mesin Kelayakan vs 2 Pakar (`docs/09` §6)
1. Siapkan **50–100 pasangan `(profil mahasiswa, syarat lowongan)`** dalam format `eval/templates/eligibility_expert_template.jsonl` (mencakup kasus `layak`, `perlu_verifikasi`, `belum_layak`, dan kasus tepi seperti profil parsial/tingkat akhir/dokumen kurang).
2. Minta **2 pakar** (dosen/praktisi rekrutmen) menilai tiap pasangan secara terpisah menjadi `layak | perlu_verifikasi | belum_layak`, lalu tetapkan `consensus`.
3. Jalankan evaluasi otomatis:
   ```bash
   cd eval
   uv run python eligibility_eval.py --input path/to/expert_pairs.jsonl --out reports/eligibility-vs-experts.md
   ```
4. Arsipkan laporan Markdown (akurasi, Cohen's kappa antar-pakar & sistem-vs-pakar, confusion matrix, serta precision/recall `belum_layak`) ke `evidence/` untuk proposal PKM-KI.
