# 01 — Fitur, Alur, dan Kriteria Penerimaan

Prioritas: **M** = wajib MVP, **S** = sebaiknya, **C** = bisa. Format penerimaan: Given/When/Then.

## F1 Tempel lowongan dan ekstraksi (M)
**Tujuan:** mengubah lowongan acak menjadi syarat terstruktur.
**Input:** teks tempel (wajib), tautan halaman publik (wajib), poster/gambar (S), panduan kampus sebagai jenis dokumen kedua (S).
**Alur:** (1) pengguna menempel; (2) klien memvalidasi panjang; (3) API membuat ekstraksi; (4) pipeline bertingkat (lihat `03`); (5) hasil tampil di lembar bedah.
**Bidang keluaran:** posisi, organisasi, bidang, lokasi, mode kerja, durasi, tanggal mulai, tenggat, semester minimal, jurusan diterima, IPK minimal, dokumen wajib, keterampilan wajib, keterampilan nilai tambah, jalur, tunjangan, kontak. Tiap bidang: `value`, `status`, `confidence`, `evidence[]`.
**Aturan:** nilai tidak ditemukan = `tidak_disebutkan`; teks mentah tidak disimpan (hanya hash untuk cache) kecuali pengguna memilih menyimpan posting; tautan yang tidak bisa dibuka → minta tempel teks.
**Kasus tepi:** lowongan Inggris atau campuran; beberapa posisi dalam satu teks (minta pilih); teks terlalu pendek atau bukan lowongan (tolak ramah); tenggat tanpa tahun; IPK skala lain; tautan Instagram/LinkedIn berlogin.
**Penerimaan:** Given teks lowongan valid, When pengguna menekan Baca lowongan, Then dalam ≤ 10 detik tampil bidang dengan status dan kutipan; Given bidang tidak ada, Then tampil "Belum disebutkan" dan bukan tebakan.

## F2 Lembar bedah: tinjau dan koreksi (M)
**Tujuan:** pengguna memeriksa dan memperbaiki hasil sebelum dipakai.
**UI:** dua panel. Kiri: teks asli dengan sorotan pada kutipan. Kanan: kartu bidang. Menyorot kartu menyorot kutipan di teks, dan sebaliknya. Mobile: tab "Teks" dan "Syarat".
**Aturan:** setiap bidang dapat diedit; koreksi dicatat (`extraction_corrections`); bidang berkeyakinan rendah ditandai "Periksa"; tombol "Konfirmasi hasil" membuat `posting`.
**Penerimaan:** Given bidang diubah, When konfirmasi, Then kelayakan memakai nilai terkoreksi dan koreksi tercatat.

## F3 Cek kelayakan (M)
**Tujuan:** menjawab "apakah aku memenuhi syarat dan apa kurangnya".
**Syarat mutlak (hard):** semester, jurusan, IPK, dokumen wajib. **Kecocokan keterampilan (soft):** kata kunci + kemiripan semantik, skor terbobot dengan rincian.
**Keluaran:** status keseluruhan (`layak`, `belum_layak`, `perlu_verifikasi`), status per kriteria (`pass`, `fail`, `unknown`), alasan, kutipan syarat, tindakan lanjutan.
**Aturan:** data profil kosong atau bidang tak disebutkan → `unknown`, bukan `fail`; tidak ada persentase tanpa rincian; panel "Bagaimana ini dihitung" menampilkan aturan dan bobot.
**Penerimaan:** Given semester profil < syarat, Then status `belum_layak` dengan alasan "semester X, syarat Y".

## F4 Peta persiapan pribadi (M)
**Tujuan:** daftar tugas bertanggal untuk satu lamaran.
**Sumber tugas:** (a) templat umum per jenis magang (mandiri, wajib kuliah, program resmi); (b) kekurangan dari kelayakan (misal portofolio belum ada); (c) opsional: **panduan kampus** yang ditempel pengguna dan dibaca engine menjadi tugas tambahan; (d) tugas buatan pengguna.
**Aturan:** tanggal dihitung mundur dari tenggat lamaran (`lead_time_days`); tugas lewat tanggal ditandai Mendesak; tugas dari panduan kampus diberi label sumber "dari panduan yang kamu tempel"; tidak pernah diklaim sebagai aturan resmi.
**Penerimaan:** Given tenggat 20 Nov dan tugas dengan lead time 8 hari, Then jatuh tempo 12 Nov.

## F5 Papan lamaran dan pengingat (M)
**Status:** `saved`, `preparing`, `ready`, `applied`, `interview`, `result`, `withdrawn`. Perpindahan antar tahap aktif (`saved`..`interview` menuju `saved`..`result` atau `withdrawn`) bersifat fleksibel (boleh maju langsung maupun koreksi mundur); `result` dapat dikoreksi mundur ke `interview`; `withdrawn` dapat dipulihkan kembali ke `saved` (keputusan relaksasi C18 di `docs/11` & `docs/22`).
**Pengingat:** email H-7, H-3, H-1 sebelum tenggat bila belum `applied` dan pengguna setuju; tautan berhenti berlangganan; tidak terkirim ganda.
**Penerimaan:** Given tenggat 7 hari lagi dan status `preparing`, When job harian berjalan, Then satu email terkirim dan tercatat.

## F6 Profil, akun, dan privasi (M)
Profil bertahap: wajib hanya program studi (teks bebas), semester, keterampilan; IPK opsional. Dokumen dimiliki berupa centang. Persetujuan per tujuan (pengingat, simpan teks lowongan, simpan transkrip latihan). Ekspor data (JSON) dan hapus akun dengan konfirmasi ulang. Panel "Data apa yang dikirim ke AI".
**Mode tamu:** boleh mencoba F1 dan F2 tanpa akun. Hasil dikembalikan sebagai **tiket ekstraksi** (JWT HS256, kedaluwarsa 60 menit) yang disimpan di `sessionStorage` browser; **tidak ada baris database** untuk tamu. Saat pengguna masuk lalu menekan "Konfirmasi hasil", tiket dikirim ke `POST /v1/extractions/confirm` dan barulah `extractions`, `extraction_corrections`, dan `postings` dibuat. Poster/gambar memerlukan akun. Detail: ADR 0005. **[Default]**

## F7 Ruang Latihan (tambahan, S)
Detail di `07-ruang-latihan.md`. Ringkas: pilih situasi (wawancara magang, sidang tugas akhir, presentasi), pilih gaya penguji (ramah, standar, tegas), sesi suara dengan karakter yang mendengarkan dan bertanya lanjutan, rangkuman cara menyampaikan (tempo, jeda, kata pengisi, struktur jawaban). Penilaian hanya soal cara menyampaikan dan struktur jawaban, tidak menilai kepribadian. Rekaman tidak disimpan.

## F8 Umpan balik dan bantuan (C)
Tombol "Membantu / tidak" di setiap hasil ekstraksi dan kelayakan; data dipakai untuk evaluasi. Halaman Bantuan singkat.

## Matriks fitur ↔ endpoint ↔ tabel
| Fitur | Endpoint (lihat `05`) | Tabel (lihat `04`) |
|---|---|---|
| F1 | `POST /v1/extractions`, `GET /v1/extractions/{id}` | `extractions` |
| F2 | `POST /v1/extractions/{id}/confirm` | `extraction_corrections`, `postings` |
| F3 | `POST /v1/postings/{id}/eligibility` | `eligibility_runs` |
| F4 | `POST /v1/postings/{id}/plan`, CRUD tugas via Supabase | `tasks` |
| F5 | CRUD via Supabase, `POST /internal/cron/reminders` | `applications`, `reminders` |
| F6 | Supabase Auth, `GET /v1/me/export`, `DELETE /v1/me` | `profiles`, `consents` |
| F7 | `/v1/practice/*` | `practice_sessions`, `practice_turns` |
