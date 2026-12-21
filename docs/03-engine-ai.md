# 03 — Engine AI

## 1. Jenis teknologi apa yang dipakai (jawaban singkat)
| Kemampuan | Jenis teknologi | Di mana |
|---|---|---|
| Membaca lowongan | **NLP information extraction**: aturan/regex (klasik) + **deep learning NER** (transformer, fine-tune) + **LLM** keluaran berskema | Pipeline ekstraksi |
| Kecocokan keterampilan | **Embedding semantik** (sentence transformer) + kamus alias | Mesin kelayakan (bagian soft) |
| Keputusan kelayakan | **Sistem berbasis aturan** (bukan ML) | Mesin kelayakan (bagian hard) |
| Poster | **OCR** atau **model multimodal** | Jalur poster |
| Latihan interview | **ASR** (pengenalan suara, deep learning), **LLM** dialog, **TTS**, analitik tempo/jeda | Ruang Latihan |
Tidak ada model yang dilatih dari nol. Satu-satunya pelatihan: fine-tune NER (Jalur B), dan hanya dipakai bila menang evaluasi atas Jalur A.

## 2. Jalur A dan Jalur B
- **Jalur A (wajib, duluan):** aturan + LLM berskema. Harus sudah daring dan teruji.
- **Jalur B (paralel):** pelabelan data → fine-tune NER → cascade penuh. Masuk produk hanya bila lebih baik atau lebih murah pada golden set.

## 3. Pipeline ekstraksi (cascade)
```
teks/tautan/poster → preprocess → Tier1 rules → Tier2 NER → (bidang kosong atau yakin rendah?) → Tier3 LLM → validasi skema + kutipan → merge → normalisasi → hasil
```
### 3.1 Preprocess
- Tautan: hanya `http/https`; resolve DNS lalu tolak IP privat/loopback/link-local (SSRF); batas ukuran 2 MB, waktu 10 dtk, maks 3 redirect; `trafilatura` untuk teks utama; jika <200 karakter atau berisi tanda login → kembalikan galat `link_unreadable`.
- Bersihkan: normalisasi spasi, hapus navigasi, deteksi bahasa (id, en, campuran), potong menjadi segmen ≤ 1.500 token dengan tumpang tindih 150.
- Redaksi PII (email, telepon, pola NIK/NIM) sebelum ke LLM.
- `text_hash = sha256(normalized_text)` untuk cache.

### 3.2 Tier 1 — aturan dan normalisasi (presisi tinggi, nol biaya)
Pola Indonesia dan Inggris, semuanya dengan tes. Contoh:
- Semester: `(minimal|min\.?|min)\s*semester\s*(\d+)`, `semester\s*(\d+)\s*(ke atas|keatas|\+)`, `mahasiswa\s*(tingkat akhir|semester akhir)` → nilai khusus `akhir`.
- IPK: `IPK\s*(minimal|min\.?|≥|>=)?\s*(\d[.,]\d{1,2})`; skala selain 4,00 → status `ambigu`.
- Tanggal: `dateparser` dengan bahasa `id,en`, `PREFER_DATES_FROM='future'`; tahun tidak ada → ambil terdekat ke depan dan tandai `ambigu`.
- Durasi: `(\d+)\s*(bulan|months?)`.
- Dokumen: peta alias → enum (`cv`, `portofolio`, `transkrip`, `surat_pengantar`, `surat_rekomendasi`, `motivation_letter`, `ktm`, `sertifikat`).
```python
# packages/ai/internsync_ai/normalize/semester.py (kerangka)
def parse_min_semester(text: str) -> Field[int | str]:
    for pat in SEMESTER_PATTERNS:
        if m := pat.search(text):
            return Field(value=to_int_or_akhir(m), status='ditemukan',
                         confidence=0.95, evidence=[Evidence(quote=m.group(0), start=m.start(), end=m.end())])
    return Field(value=None, status='tidak_disebutkan', confidence=1.0, evidence=[])
```
**Tes wajib:** variasi penulisan, angka Romawi, koma vs titik desimal, "ke atas", rentang ("semester 5-7" → min 5), dua IPK, negasi ("tanpa batas IPK").

### 3.3 Tier 2 — NER hasil fine-tune (Jalur B)
- **Label (BIO):** `POSITION, COMPANY, FIELD, LOCATION, DURATION, DEADLINE, MIN_SEMESTER, MIN_GPA, MAJOR, DOCUMENT, SKILL_REQUIRED, SKILL_PREFERRED, BENEFIT, CONTACT`.
- **Model dasar (kandidat, pilih lewat eval):** keluarga IndoBERT (mis. `indobenchmark/indobert-base-p1`), XLM-RoBERTa base (`xlm-roberta-base`), mDeBERTa. Verifikasi ketersediaan dan lisensi di Hugging Face.
- **Data:** JSONL `{tokens: [...], labels: [...], meta: {org, lang, format}}`. Ukuran awal 500–1.000+ lowongan. Pembagian **per organisasi**. Pra-label LLM → koreksi manusia. Golden set terpisah.
- **Pelatihan (resep baku):** `AutoModelForTokenClassification`, panjang maks 512 dengan jendela geser (stride 128), lr 2e-5–5e-5, batch 16, 3–10 epoch + early stopping, 3 seed, metrik `seqeval` (precision, recall, F1 per label), simpan model terbaik per F1 validasi. Jalankan di Colab/Kaggle GPU.
- **Inferensi:** CPU, ekspor ONNX bila perlu; keluaran span + skor; normalizer (3.2) mengubah span jadi nilai.
- **Kalibrasi:** ambang keyakinan disetel pada set validasi.

### 3.4 Tier 3 — LLM berskema
- Dipanggil hanya untuk bidang kosong atau keyakinan rendah, atau segmen sulit (tabel, format campuran).
- Antarmuka: `LLMClient.extract(schema, text, missing_fields) -> dict`; suhu 0; keluaran berskema JSON (structured output bawaan penyedia atau Instructor); validasi Pydantic; **satu kali** ulang dengan pesan galat; gagal → `needs_review`.
- **Verifikasi kutipan (anti-halusinasi):** setiap `evidence.quote` harus ada di teks sumber (cocok persis, atau fuzzy `rapidfuzz.partial_ratio ≥ 90`). Gagal → bidang dikosongkan atau `ambigu`.
- Prompt: `prompts/extract_lowongan.md`. Aturan inti: kutip persis, jangan menebak, gunakan `tidak_disebutkan`.
- **Pemilihan model:** 2–3 kandidat multimodal yang kuat berbahasa Indonesia dibandingkan pada golden set (F1, halusinasi, biaya per ekstraksi, latensi). Pilih berdasarkan data. Jangan mengunci nama model di kode; ambil dari env.

### 3.5 Router dan merge
```python
def run(text):
    f = tier1(text)                       # field -> Field
    if ner_enabled: f = merge(f, tier2(text), prefer_numeric_from=tier1)
    missing = [k for k in CORE_FIELDS if f[k].status != 'ditemukan' or f[k].confidence < THRESH[k]]
    if missing and budget_ok():
        f = merge(f, tier3(text, missing))
    f = verify_evidence(f, text)          # buang yang kutipannya tidak ada
    return normalize(f)
```
Aturan merge: Tier 1 menang untuk bidang numerik; konflik antartier pada bidang penting → `ambigu` dan ditunjukkan ke pengguna.

### 3.6 Jalur poster
Opsi (pilih lewat uji 50 poster): (a) OCR (PaddleOCR atau Tesseract `ind`) → pipeline teks; (b) model multimodal langsung. Ukur CER, F1 per bidang, biaya, latensi. Poster dihapus dari Storage setelah analisis (TTL ≤ 1 jam).

### 3.7 Jenis dokumen "panduan kampus"
Dokumen yang ditempel mahasiswa (panduan magang kampusnya). Skema berbeda (`schema/guide.schema.json`): daftar `steps` {judul, deskripsi, jenis (`dokumen`,`persetujuan`,`pelaporan`,`lainnya`), `lead_time_days` jika disebut, dokumen terkait, kutipan}. Pipeline: Tier 3 LLM berskema (Tier 1–2 tidak berlaku). Hasil menjadi tugas `source='guide'` dengan label "dari panduan yang kamu tempel". Tidak pernah dipresentasikan sebagai aturan resmi.

## 4. Mesin kelayakan (deterministik)
Lokasi: `packages/ai/internsync_ai/eligibility/`. Fungsi murni, tanpa I/O dan tanpa LLM; **tidak boleh mengimpor LLMClient**.
```python
def evaluate(profile: Profile, req: JobRequirements, weights: Weights) -> EligibilityResult: ...
```
- **Hard:** `min_semester` (profil `semester` ≥ syarat; `akhir` butuh `semester ≥ profil.semester_akhir` atau pengguna menyatakan tingkat akhir), `accepted_majors` (cocok lewat alias dan rumpun, `rapidfuzz` ≥ 88), `min_gpa`, `required_documents` (`fail` hanya bila pengguna menyatakan belum punya).
- Status tiap kriteria: `pass | fail | unknown | not_applicable`. Data profil kosong atau syarat tak disebutkan → `unknown`.
- **Overall:** ada `fail` → `belum_layak`; tanpa `fail` tetapi ada `unknown` → `perlu_verifikasi`; selain itu `layak`.
- **Soft (keterampilan):** `1.0` cocok persis atau alias, `0.5` mirip semantik (embedding ≥ ambang, default 0.82, disetel pada pasangan berlabel), `0` lainnya. `skor = Σ w_i s_i / Σ w_i`; bobot awal: wajib 0.5, nilai tambah 0.2, minat bidang 0.2 **[divalidasi pakar]** (bobot `pengalaman` dihapus karena profil MVP tidak punya field itu; ditambahkan lagi hanya lewat ADR). Selalu tampil dengan rincian.
- Setiap `reason_code` dan `action_code` dipetakan ke satu sumber templat kalimat Indonesia (`apps/web/lib/copy/eligibility.ts` dan salinan di paket AI untuk tes).
- **Kasus tepi wajib diuji:** semester akhir vs angka, IPK tanpa skala, jurusan campuran, dua jurusan diterima, dokumen opsional, tenggat lewat, profil kosong, bidang bertentangan antartier.

## 5. Kecocokan keterampilan
1. Normalisasi: huruf kecil, hapus tanda baca, peta alias dari `schema/skills_taxonomy.yaml` (mis. "ms excel" = "excel").
2. Cocok persis atau alias → 1.0.
3. Sisanya: embedding (`intfloat/multilingual-e5-small` atau `paraphrase-multilingual-MiniLM-L12-v2`, pilih lewat uji) → cosine ≥ ambang → 0.5.
4. Embedding dihitung sekali per istilah dan di-cache.

## 6. Pembangkit peta persiapan
`packages/ai/internsync_ai/plan/`. Masukan: posting (tenggat, jalur), hasil kelayakan (kekurangan), templat (`schema/plan_templates.yaml`), opsional langkah dari panduan kampus, tugas buatan pengguna.
Algoritma: pilih templat sesuai `jalur`; tambah tugas dari tiap `fail` (misal portofolio → "Susun portofolio", `lead_time_days` 10); tambah langkah panduan; hitung `due_date = tenggat − lead_time_days`; urut berdasarkan `due_date`; tandai `urgent` bila `due_date < hari ini + 3`; simpan di `tasks` dengan `source` dan `template_key`.
Detail implementasi (`plan/generator.py`): kunci baris = `template_key` templat/gap, `guide:<key>` untuk langkah panduan, `user:<judul>` untuk tugas pengguna; baris `source='user'` dan `status='done'` dipertahankan apa adanya, sisanya dibuat ulang dari templat sehingga regenerasi idempoten; tugas pengguna di urutan pertama, lalu `due_date` menaik, tugas tanpa tanggal paling akhir.

## 7. Ruang Latihan (ringkas)
Lihat `07-ruang-latihan.md`: ASR (Web Speech API id-ID untuk MVP; Whisper/ASR cloud sebagai peningkatan), LLM dialog dengan persona, TTS, analitik di klien (tempo, jeda, kata pengisi), penilaian struktur jawaban oleh LLM berskema (rubrik), avatar 3D VRM.

## 8. Pencatatan versi dan biaya
`pipeline_version` = gabungan versi aturan, model NER (atau `none`), model LLM, dan prompt hash, mis. `r3+ner:none+llm:<id>+p:ab12`. Setiap pemanggilan LLM mencatat `llm_usage` (token masuk/keluar, biaya). Batas harian dari env.

## 9. Evaluasi
Harness di `eval/harness.py` menjalankan pipeline pada golden set dan menghasilkan laporan: kecocokan persis dan F1 per bidang, halusinasi, persentase koreksi, biaya, latensi, kasus gagal. Ablasi: aturan saja, NER saja, LLM saja, cascade. Rincian di `09`.
