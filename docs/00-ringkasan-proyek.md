# 00 — Ringkasan Proyek

## 1. Konteks
INTERNSYNC diajukan ke Pekan Kreativitas Mahasiswa 2026 skema **PKM-KI (Karya Inovatif)**, tema Penguatan pendidikan, sains, dan teknologi. KI menilai produk yang **sudah berfungsi dan teruji pada pengguna nyata**. Paradigmanya rekayasa teknologi terapan: mengintegrasikan teknologi yang sudah ada menjadi solusi siap pakai, bukan riset penemuan baru.

Tim: Gogoy/Yoga (ketua; backend, data, pipeline AI, evaluasi), Mahardika (frontend), Devi (UI/UX dan penulisan proposal), Caca (data, survei, uji pengguna, proposal).

## 2. Masalah
Mahasiswa menemukan lowongan magang di banyak tempat (Instagram, LinkedIn, grup WhatsApp, situs perusahaan) dengan format syarat yang berbeda-beda. Mereka sulit memastikan: apakah saya memenuhi syarat, apa yang harus disiapkan, kapan tenggatnya, dan bagaimana mengelola banyak lamaran sekaligus. Akibatnya: melamar tanpa memenuhi syarat, dokumen terlambat, tenggat terlewat.

## 3. Solusi
1. **Baca lowongan:** pengguna menempel teks, tautan, atau poster. Engine mengekstrak persyaratan terstruktur beserta kutipan sumber.
2. **Cek kelayakan:** perbandingan syarat dengan profil mahasiswa lewat aturan deterministik, dengan alasan dan tindakan lanjutan.
3. **Peta persiapan pribadi:** daftar tugas bertanggal, dihitung mundur dari tenggat. Opsional: pengguna menempel panduan magang kampusnya sendiri, dibaca oleh engine yang sama.
4. **Papan lamaran dan pengingat.**
5. **Ruang Latihan (fitur tambahan):** latihan wawancara, sidang tugas akhir, atau presentasi dengan penguji virtual berkarakter yang mendengarkan jawaban dan bertanya lanjutan.

## 4. Pengguna
Mahasiswa S1/D3/D4 di Indonesia yang mencari magang, terutama semester 5 ke atas. Satu-satunya aktor di sistem. Tidak ada peran admin kampus, staf prodi, atau fakultas.

## 5. Prinsip produk
- **Transparan:** setiap hasil punya alasan dan kutipan sumber, bisa dikoreksi pengguna.
- **Jujur terhadap ketidakpastian:** "Belum disebutkan" lebih baik daripada tebakan.
- **Cepat sampai nilai:** hasil pertama dalam kurang dari 60 detik, tanpa daftar akun (mode tamu).
- **Privasi dulu:** data minimal, profil tidak dikirim ke AI, suara tidak disimpan.
- **Bukan penjamin:** hasil adalah alat bantu; aturan resmi kampus dan perusahaan tetap berlaku.

## 6. Ruang lingkup
| Tingkat | Isi |
|---|---|
| MVP (wajib) | F1 ekstraksi, F2 lembar bedah, F3 kelayakan, F4 peta persiapan, F5 papan dan pengingat, F6 profil dan privasi |
| Fitur tambahan (bertahap) | F7 Ruang Latihan: tahap 1 suara + karakter sederhana, tahap 2 karakter 3D, tahap 3 reaksi adaptif |
| Di luar lingkup | hub lowongan/scraping, komunitas, penilaian CV otomatis, marketplace, aplikasi native, panel admin kampus, integrasi sistem kampus |

## 7. Keputusan terkunci (log)
| # | Keputusan | Alasan |
|---|---|---|
| D1 | Skema PKM-KI, produk web responsif (PWA) | Produk digital dianggap skala penuh bila langsung dipakai pengguna |
| D2 | **Tanpa pihak kampus/fakultas**: hanya mahasiswa | Menghilangkan ketergantungan SOP dan izin; fokus ke engine |
| D3 | Panduan kampus hanya lewat tempel oleh mahasiswa (opsional) | Tetap mendukung aturan kampus tanpa kerja sama kampus |
| D4 | Database dan autentikasi: **Supabase** (Postgres, Auth, Storage, RLS) | Pilihan tim; cepat dan aman |
| D5 | Backend engine: Python (FastAPI); frontend: Next.js + TypeScript | Ekosistem AI dan web paling matang |
| D6 | Kelayakan deterministik; AI hanya membaca | Bisa diuji dan dipertanggungjawabkan |
| D7 | Pipeline ekstraksi bertingkat: aturan → NER fine-tune → LLM | Akurat, murah, dan terukur per tier |
| D8 | MVP tidak menerima unggahan CV/transkrip | Meminimalkan data pribadi |
| D9 | Ruang Latihan adalah fitur tambahan dan dibangun bertahap setelah MVP berjalan | Mengelola risiko KI |
| D10 | Palet resmi: Deep Navy #102A56, Digital Blue #2878F0, Sky Blue #8ECDF5, Cloud Blue #EAF4FF, White #FFFFFF | Identitas visual |

## 8. Glosarium
- **Ekstraksi:** mengubah teks lowongan menjadi data terstruktur beserta kutipan bukti.
- **Lembar bedah:** layar yang menampilkan teks asli dengan sorotan dan daftar syarat hasil ekstraksi berdampingan.
- **Kelayakan:** perbandingan syarat dengan profil; status `layak`, `belum_layak`, atau `perlu_verifikasi`.
- **Peta persiapan:** daftar tugas bertanggal untuk satu lamaran.
- **Panduan kampus:** teks panduan magang yang ditempel mahasiswa sendiri, dibaca engine untuk menambah tugas.
- **Golden set:** lowongan berlabel manusia untuk menguji akurasi, tidak pernah dipakai melatih.
- **Cascade:** urutan pembaca lowongan: aturan, model kecil (NER), LLM.
- **Ruang Latihan:** simulasi wawancara atau sidang dengan karakter penguji.

## 9. Metrik keberhasilan (target awal, hipotesis)
F1 ekstraksi bidang inti ≥ 0,85; halusinasi < 5%; hasil ekstraksi teks ≤ 10 detik kasus umum; SUS ≥ 68 pada ≥ 30 mahasiswa; ≥ 80% peserta uji menyelesaikan alur utama tanpa bantuan; waktu persiapan satu lamaran turun dibanding baseline survei.
