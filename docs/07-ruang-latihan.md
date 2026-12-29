# 07 — Ruang Latihan (fitur tambahan)

Latihan wawancara magang atau presentasi studi kasus magang dengan **penguji virtual berkarakter** yang mendengarkan jawaban mahasiswa dan bertanya lanjutan. Dibangun **bertahap setelah MVP berjalan** (keputusan D9). Setiap tahap harus bisa dirilis sendiri. *(Catatan pembaruan 2026-12-29 / Batch G1.1: skenario "Sidang tugas akhir / skripsi" dihapus agar Ruang Latihan 100% fokus pada kesiapan magang mahasiswa.)*

## 1. Tahap
| Tahap | Isi | Penerimaan |
|---|---|---|
| **1. Suara + karakter sederhana** | Mikrofon → teks (ASR), LLM bertanya, suara balik (TTS), karakter 2D/statis dengan status dan gerak sederhana, rangkuman metrik | Sesi 3 pertanyaan selesai end-to-end; rangkuman muncul; tanpa audio tersimpan |
| **2. Karakter 3D (VRM)** | Karakter 3D semi-realistis di browser dengan kedip, anggukan saat mendengarkan, gerak bibir mengikuti suara, ekspresi dasar | 30 fps pada laptop menengah; gerak bibir sinkron; fallback ke 2D bila WebGL gagal |
| **3. Reaksi adaptif** | Karakter bereaksi terhadap tempo, jeda, kebingungan (alis, miring kepala), eskalasi tingkat kesulitan | Aturan reaksi terdokumentasi dan teruji; tidak menilai kepribadian |
Aturan: tahap 2 dan 3 tidak boleh mengganggu inti produk (F1–F6). Bila waktu mepet, berhenti di tahap 1.

## 2. Arsitektur
```
Mic → ASR (klien) → transkrip + metrik klien → POST /turns → LLM dialog (stream) → potongan kalimat → TTS → audio → AnalyserNode → gerak bibir (VRM)
                                                   └→ (akhir sesi) /finish → LLM rubrik berskema → rangkuman
```
Komponen: `AvatarStage` (React Three Fiber atau canvas 2D), `useSpeechRecognition`, `useTts`, `useSessionMachine`, endpoint `/v1/practice/*` (lihat `05`).

## 3. Mesin status sesi (klien)
`idle → asking → waiting_for_user → listening → thinking → asking …  → finished`.
- `asking`: karakter bicara (TTS), caption muncul, mic nonaktif.
- `waiting_for_user`: tombol mic aktif, hitung mundur opsional.
- `listening`: ASR berjalan, level suara tampil, karakter mengangguk. Akhir giliran bila hening ≥ 1,5 detik (dapat disetel) atau pengguna menekan "Selesai menjawab".
- `thinking`: karakter menunggu (miring kepala ringan), maksimum 6 detik; lewat dari itu tampilkan pertanyaan teks dulu.
- Galat: mic ditolak → tawarkan jawab dengan mengetik; tidak ada suara 8 detik → "Tidak terdengar apa-apa. Coba dekatkan mikrofon atau jawab dengan mengetik."

## 4. Pengenalan suara (ASR)
- **MVP:** Web Speech API (`SpeechRecognition`, `lang: 'id-ID'`, `continuous: true`, `interimResults: true`). Dukungan terbaik di Chrome/Edge; Safari terbatas; Firefox tidak ada. Deteksi dukungan, tampilkan pesan dan mode ketik bila tidak ada.
- **Peningkatan [PILIH]:** rekam audio di klien → kirim potongan ke ASR server (faster-whisper model kecil/menengah, atau API ASR) → teks. Biaya dan latensi diukur; audio dihapus segera setelah transkripsi.
- Ukur WER pada 20 rekaman contoh bahasa Indonesia (aksen beragam) sebelum menjanjikan akurasi.

## 5. Dialog dan penilaian
- **Persona dan gaya:** `prompts/interviewer.md` (basis + persona wawancara magang & presentasi studi kasus magang + modifikasi gaya ramah/standar/tegas).
- **Bank pertanyaan:** ambil dari `requirements` posting bila ada (keterampilan wajib, tanggung jawab), jika tidak pakai bank umum per situasi. Maksimal 3 pertanyaan inti dan 1 pertanyaan lanjutan per jawaban.
- **Aturan LLM:** satu pertanyaan per giliran; tidak menilai pribadi/penampilan/aksen; tidak meminta data pribadi; bahasa Indonesia; singkat (≤ 40 kata).
- **Metrik klien:** `wpm = kata / menit bicara`; `fillers` = pencocokan leksikon (`eee, emm, anu, jadi, nah, apa ya, gitu, kayak, ehm`) sadar konteks pada transkrip; `pauses` = jeda > 1,2 detik antar kata/kalimat (berdasarkan stempel waktu hasil sementara atau VAD); `duration_s`.
- **Struktur jawaban (LLM berskema, `prompts/rubric.md`):** wawancara magang → STAR (Situasi, Tugas, Aksi, Hasil); presentasi studi kasus magang → Pesan utama, Bukti/data, Ajakan. Keluaran: skor per bagian (0/1), catatan, satu saran paling berdampak.
- **Rangkuman:** tempo, jeda, kata pengisi, struktur, saran. Penilaian hanya soal cara menyampaikan dan struktur jawaban. **Dilarang** menilai kepribadian, kecerdasan, atau kelayakan seseorang.

## 6. Suara balik (TTS)
- **MVP:** `speechSynthesis` browser dengan suara `id-ID` bila ada. Kelemahan: tidak bisa disadap untuk analisis amplitudo.
- **Tahap 2 [PILIH]:** TTS cloud berbahasa Indonesia yang mengembalikan audio (mp3/wav) → diputar lewat `AudioContext` + `AnalyserNode` untuk gerak bibir. Pecah keluaran LLM per kalimat, antrikan TTS (target waktu-ke-audio pertama ≤ 2,5 detik).

## 7. Karakter 3D (tahap 2)
- **Format:** VRM. Muat dengan `GLTFLoader` + `VRMLoaderPlugin` dari `@pixiv/three-vrm`; render dengan Three.js (`@react-three/fiber`). Muat lewat `dynamic import` hanya di rute latihan.
- **Aset:** buat dengan VRoid Studio (gratis) atau model berlisensi yang mengizinkan penggunaan ini. **Periksa lisensi** dan catat di `docs/adr/`. Ukuran target ≤ 10–15 MB, tekstur dikompres. Simpan di `apps/web/public/avatars/penguji.vrm`.
- **Ekspresi VRM:** `aa, ih, ou, ee, oh` (bentuk mulut), `blink`, `happy`, `relaxed`, `surprised`. 
- **Gerak bibir:** nilai `aa` = fungsi halus dari amplitudo `AnalyserNode` (lerp, batas 0–1); opsi lanjutan: peta vokal dari teks per kata dengan stempel waktu.
- **Gerak prosedural:** napas (rotasi dada sinus kecil), anggukan saat `listening` (rotasi kepala sinus 2,6 detik, amplitudo ±2°), kedip acak 3–6 detik, arah pandang ke kamera dengan sedikit variasi, miring kepala saat `thinking`. Panggil `vrm.update(delta)` tiap frame.
- **Kinerja:** batasi pixel ratio (≤ 2), matikan bayangan berat, satu cahaya arah + ambien, 30 fps cukup. Fallback ke 2D bila WebGL tidak tersedia atau perangkat lambat.
- **Tampilan:** panggung navy, karakter semi-realistis berpakaian rapi (blazer), kacamata opsional untuk persona dosen; tidak memakai wajah tokoh nyata.

## 8. Reaksi adaptif (tahap 3)
Aturan (di `apps/web/lib/practice/reactions.ts`, diuji unit):
| Pemicu | Reaksi karakter | Tindakan dialog |
|---|---|---|
| Tempo > 170 kata/menit | alis naik, miring kepala | satu isyarat teks "Coba pelan sedikit" setelah giliran |
| Jeda panjang ≥ 5 detik | anggukan menunggu | tidak menyela |
| Banyak istilah teknis (LLM tandai) | ekspresi bingung ringan | pertanyaan klarifikasi |
| Jawaban tanpa hasil konkret | alis terangkat | pertanyaan lanjutan "Apa hasilnya?" |
Setiap reaksi bersifat isyarat penyampaian, bukan penghakiman.

## 9. Privasi
Audio tidak dikirim ke server kecuali mode ASR server dipakai, dan dihapus segera. Transkrip tidak disimpan kecuali persetujuan `store_practice_transcript`. Rangkuman (angka dan saran) tersimpan di `practice_sessions.summary`. Teks jawaban yang dikirim ke LLM: hanya yang diucapkan pengguna, tanpa profil. Tampilkan `DataFlowNote` sebelum sesi.

## 10. Aksesibilitas
Caption selalu tampil. Jawab dengan mengetik sebagai alternatif. Pintasan: Spasi = mulai/selesai menjawab. Status sesi di `aria-live`. Karakter punya teks alternatif.

## 11. Biaya dan batas
Batas 10 sesi/hari/pengguna **[Default]**. Hitung biaya per sesi (LLM dialog + rubrik + TTS + ASR bila server) dan tampilkan di laporan; matikan fitur bila anggaran harian habis.

## 12. Pengujian
Unit: mesin status, leksikon kata pengisi, perhitungan metrik, aturan reaksi. Komponen: `AvatarStage` (fallback), `useSessionMachine`. E2E: sesi 3 pertanyaan dengan ASR/TTS dipalsukan. Manual: uji di Chrome dan Edge, perangkat menengah, mic nyata. Evaluasi: WER ASR, persepsi pengguna (SUS fitur, kenyamanan karakter), validitas rubrik (selaraskan dengan penilaian 2 dosen/praktisi pada 10 rekaman).

## 13. Keterbatasan yang harus jujur disampaikan
Akurasi ASR bergantung aksen dan lingkungan; karakter bukan manusia dan tidak menggantikan latihan dengan orang; penilaian hanya heuristik penyampaian dan struktur.
