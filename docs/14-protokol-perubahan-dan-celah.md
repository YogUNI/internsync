# 14 — Status Kelengkapan, Celah, dan Protokol Perubahan

Dokumen ini jujur soal apa yang **belum** ada di paket, dan menetapkan cara mengubah spesifikasi tanpa membuat dokumen, diagram, dan kode saling bertentangan.

## 1. Status kelengkapan paket (v1.0)
| Area | Status | Catatan |
|---|---|---|
| Spesifikasi produk dan fitur | Lengkap untuk v1 | Masih ada keputusan terbuka (`11`) |
| Arsitektur dan tech stack | Lengkap sebagai arahan | **Belum dijalankan.** Versi paket, perintah CLI, dan jalur folder skills agen perlu diverifikasi saat Fase 0 |
| Skema database dan RLS | Sintaks lolos parser Postgres | Belum diuji di proyek Supabase nyata; tes RLS belum ada |
| Diagram (24) | Lolos parser Mermaid | Belum ditinjau visual satu per satu |
| Desain UI | Token, arah, dan papan referensi | Belum ada prototipe Figma lengkap, aset karakter, dan ikon final |
| Kode | **Belum ada** | Hanya kerangka dan potongan di dokumen |
| Data | **Belum ada** | Golden set, data latih, fixture lowongan |
| Aset | **Belum ada** | Model VRM, logo final, teks kebijakan privasi |

## 2. Artefak yang belum ada dan harus dibuat (oleh agen atau tim)
| Artefak | Fase | Kriteria selesai |
|---|---|---|
| `Dockerfile` API (multi-stage, non-root), `docker-compose.yml` | 0 | Image berjalan, `/healthz` 200 |
| Workflow CI YAML (web, api, eval) dan `pre-commit` (ruff, eslint, gitleaks) | 0 | PR percobaan hijau |
| `supabase/seed.sql` dan `.env.example` terisi nama variabel | 0 | `supabase db reset` mulus |
| Tes RLS dua pengguna | 1 | Semua tabel pengguna lolos |
| `lib/copy/eligibility.json` (kunci alasan → kalimat Indonesia) dan `weights.yaml` | 4 | Dipakai API dan web |
| 15 fixture lowongan nyata beserta keluaran yang diharapkan | 3 | Tes Tier 1 memakainya |
| `eval/harness.py` dan format `golden.jsonl` | 7 | `make eval-smoke` berjalan |
| `docs/annotation-guide.md` (pedoman pelabelan untuk Caca, dengan contoh) | 7 | Dua pelabel memakainya |
| Konfigurasi Label Studio atau templat spreadsheet pelabelan | 7 | Dipakai pelabel |
| Adapter `LLMClient` untuk penyedia terpilih + ADR pemilihan | 3, 7 | Lolos tes kontrak |
| Halaman Kebijakan Privasi (draf, ditinjau dosen pendamping) | 6 | Terbit |
| ADR lisensi aset VRM dan aset karakter | 8 | Lisensi terdokumentasi |
| Ikon dan logo final (set Lucide + logo sinkron) | 2 | Dipakai komponen |
| README per aplikasi (`apps/web`, `apps/api`) | 0 | Cara jalan, tes, env |

## 3. Protokol perubahan
Spesifikasi **pasti** akan berubah. Itu normal. Yang tidak boleh terjadi: perubahan diam-diam yang membuat dokumen dan kode berbeda.

### 3.1 Tiga tingkat perubahan
| Tingkat | Contoh | Yang harus dilakukan |
|---|---|---|
| **A. Kecil** | Teks antarmuka, jarak, urutan elemen, nama variabel | Langsung PR; perbarui salinan bila ada |
| **B. Perilaku** | Fitur baru/dihapus, bidang baru di skema ekstraksi, endpoint, tabel, status | Perbarui dokumen sumber (`01`/`04`/`05`), **diagram terkait**, migrasi atau kontrak API, tes, dan `CHANGELOG.md` dalam **PR yang sama** |
| **C. Arsitektur atau aturan emas** | Ganti penyedia/stack, pindahkan keputusan ke LLM, kirim data baru ke pihak ketiga, tambah peran pengguna | **ADR dulu** (`docs/adr/`), persetujuan ketua tim, lalu proses tingkat B |

### 3.2 Urutan kerja saat spesifikasi berubah
1. Tulis alasan (ADR untuk tingkat C; satu paragraf di `11` atau PR untuk B).
2. Ubah dokumen sumber yang benar (urutan acuan: `00/01` > `02–09` > `13` > `12`).
3. Ubah diagram Mermaid (`13` dan `diagrams/*.mmd`).
4. Ubah skema/kontrak: migrasi baru (jangan edit yang sudah di-push), regenerasi tipe, perbarui `schema/*.json`.
5. Ubah tes lebih dulu, lalu kode.
6. Catat di `CHANGELOG.md` (tanggal, ringkasan, tingkat, dokumen terdampak).

### 3.3 Area stabil dan area fleksibel
| Stabil (ubah hanya dengan ADR) | Fleksibel (boleh disesuaikan lewat tingkat A atau B) |
|---|---|
| Aturan emas, tanpa pihak kampus, kelayakan deterministik, profil tak dikirim ke AI, tanpa scraping | Tata letak dan gaya visual di dalam token, urutan elemen layar |
| Inti model data (`profiles`, `extractions`, `postings`, `applications`, `tasks`) | Kolom tambahan, indeks, tabel pendukung |
| Skema ekstraksi (bidang inti) | Bidang tambahan opsional |
| Pilihan Supabase sebagai database dan auth | Penyedia LLM, OCR, email, hosting API (ditandai **[PILIH]**) |
| Palet resmi | Detail komponen, ikon, animasi |
| Fitur MVP F1–F6 | Ruang Latihan (tahap, cakupan, urutan) |

### 3.4 Aturan untuk agen
- Jangan menyimpang diam-diam. Jika spesifikasi salah atau tidak mungkin: hentikan langkah itu, tulis temuan (yang diharapkan, kenyataan, usulan) di `11` atau ADR, lanjutkan langkah lain yang tidak terblokir.
- Jika perintah atau versi di dokumen ternyata tidak berlaku, perbaiki dokumen dalam PR yang sama dan catat di `CHANGELOG.md`.
- Jangan memutuskan sendiri butir kategori A (strategis) dan E (hukum/administrasi) di `11`.

### 3.5 Menjaga keselarasan
Templat PR (`.github/pull_request_template.md`) memuat pertanyaan: dokumen diperbarui? diagram diperbarui? migrasi/kontrak? tes? CHANGELOG? Tinjauan manusia memeriksa itu sebelum menggabungkan.

## 4. Tinjauan akhir tiap fase (15 menit)
Demo fitur fase itu · tunjukkan bukti kriteria selesai (perintah dan hasil) · angka evaluasi bila ada · daftar perubahan spesifikasi dan ADR · risiko dan pertanyaan baru · keputusan: lanjut, ubah rencana, atau potong cakupan.
