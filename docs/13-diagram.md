# 13 — Diagram (Mermaid)

Semua diagram juga tersedia sebagai berkas `.mmd` di folder `diagrams/`. Render di GitHub, VS Code (ekstensi Mermaid) atau https://mermaid.live. Bila diagram bertentangan dengan dokumen `00`–`09`, perbaiki dokumen dulu, lalu diagram.

### D01 — Konteks sistem
```mermaid
flowchart LR
  M["Mahasiswa"] -->|"lowongan, profil, koreksi, jawaban latihan"| S(("INTERNSYNC"))
  S -->|"syarat, kelayakan, tugas, rangkuman"| M
  S -->|"hanya teks lowongan dan teks jawaban"| LLM["Penyedia model AI"]
  LLM -->|"hasil terstruktur, pertanyaan"| S
  S -->|"pengingat tenggat"| E["Layanan email"]
  S -.->|"membaca halaman yang diberikan pengguna"| W["Halaman lowongan publik"]
```

### D02 — Use case
```mermaid
flowchart LR
  M(["Mahasiswa"])
  subgraph SYS["INTERNSYNC"]
    U1["Tempel lowongan"]
    U2["Tinjau dan koreksi hasil"]
    U3["Cek kelayakan"]
    U4["Lihat peta persiapan"]
    U5["Tempel panduan kampus (opsional)"]
    U6["Kelola papan lamaran dan pengingat"]
    U7["Atur profil dan persetujuan data"]
    U8["Latihan wawancara atau sidang"]
  end
  AI(["Penyedia AI"])
  EM(["Layanan email"])
  M --> U1
  M --> U2
  M --> U3
  M --> U4
  M --> U5
  M --> U6
  M --> U7
  M --> U8
  U1 -.-> AI
  U5 -.-> AI
  U8 -.-> AI
  U6 -.-> EM
```

### D03 — Alur pengguna
```mermaid
flowchart TD
  A["Beranda: tempel lowongan atau tautan"] --> B["Sistem membaca lowongan"]
  B --> C["Lembar bedah: tinjau syarat dan kutipan"]
  C --> D{"Ada yang keliru?"}
  D -->|"ya"| E["Koreksi bidang"]
  E --> C
  D -->|"tidak"| F{"Sudah masuk akun?"}
  F -->|"belum"| G["Masuk lewat tautan email"]
  G --> H
  F -->|"sudah"| H["Konfirmasi hasil menjadi posting"]
  H --> I{"Profil sudah ada?"}
  I -->|"belum"| J["Onboarding profil"]
  J --> K
  I -->|"sudah"| K["Hasil kelayakan"]
  K --> L["Peta persiapan pribadi"]
  L --> M["Papan lamaran"]
  M --> N["Pengingat tenggat lewat email"]
  L -.->|"opsional"| O["Tempel panduan kampus"]
  O --> L
  M -.->|"menjelang wawancara"| P["Ruang Latihan"]
```

### D04 — Arsitektur komponen
```mermaid
flowchart TB
  subgraph Klien["Browser"]
    WEB["Next.js: UI, PWA"]
  end
  subgraph SB["Supabase (Singapura)"]
    AUTH["Auth"]
    PG[("Postgres + RLS")]
    ST["Storage (poster sementara)"]
    CRON["pg_cron"]
  end
  subgraph API["FastAPI (container)"]
    R["Router + verifikasi JWT"]
    SVC["Services: ekstraksi, kelayakan, rencana, latihan, biaya"]
    AI["packages/ai: preprocess, Tier1, Tier2 NER, Tier3 LLM, kelayakan, plan"]
  end
  EXT1["Penyedia LLM"]
  EXT2["Layanan email"]
  WEB -->|"login"| AUTH
  WEB -->|"CRUD di bawah RLS"| PG
  WEB -->|"unggah poster"| ST
  WEB -->|"engine: Bearer JWT"| R
  R --> SVC --> AI
  SVC -->|"service role"| PG
  AI -->|"teks lowongan saja"| EXT1
  CRON -->|"harian"| R
  SVC --> EXT2
```

### D05 — Sekuens ekstraksi lowongan
```mermaid
sequenceDiagram
  actor M as Mahasiswa
  participant W as Web
  participant A as API
  participant P as Paket AI
  participant L as Penyedia LLM
  participant D as Database
  M->>W: tempel lowongan
  W->>A: POST /v1/extractions
  A->>A: validasi, SSRF-guard, cek cache hash
  A->>P: jalankan pipeline
  P->>P: Tier 1 aturan, Tier 2 NER
  opt ada bidang kosong atau yakin rendah
    P->>L: teks lowongan dan bidang yang kosong
    L-->>P: JSON berskema
  end
  P->>P: validasi skema dan kutipan, merge, normalisasi
  P-->>A: hasil dan versi pipeline
  A->>D: simpan extractions dan llm_usage
  A-->>W: hasil dengan bukti
  W-->>M: lembar bedah
```

### D06 — Pipeline AI bertingkat
```mermaid
flowchart TD
  IN["Teks, tautan, atau poster"] --> PRE["Pra-pemrosesan: bersihkan, bahasa, segmen, redaksi PII, hash"]
  PRE --> T1["Tier 1: aturan dan normalizer"]
  T1 --> T2["Tier 2: NER fine-tune (bila aktif)"]
  T2 --> Q{"Bidang inti terisi dan yakin?"}
  Q -->|"ya"| V
  Q -->|"tidak dan anggaran ada"| T3["Tier 3: LLM berskema untuk bidang sisa"]
  Q -->|"tidak dan anggaran habis"| MAN["Tandai perlu ditinjau, isi manual"]
  T3 --> VAL{"Skema valid?"}
  VAL -->|"tidak, ulang 1x lalu gagal"| MAN
  VAL -->|"ya"| V["Verifikasi kutipan ada di sumber"]
  V --> MG["Merge dan normalisasi"]
  MG --> OUT["Hasil terstruktur dengan bukti"]
  MAN --> OUT
```

### D07 — Mesin kelayakan
```mermaid
flowchart TD
  IN["Posting terkonfirmasi + profil"] --> H["Nilai syarat mutlak: semester, jurusan, IPK, dokumen"]
  H --> R["Hasil per syarat: pass, fail, unknown"]
  R --> F{"Ada fail?"}
  F -->|"ya"| BL["belum_layak"]
  F -->|"tidak"| U{"Ada unknown?"}
  U -->|"ya"| PV["perlu_verifikasi"]
  U -->|"tidak"| LY["layak"]
  IN --> SK["Kecocokan keterampilan: exact, alias, embedding"]
  SK --> SC["Skor terbobot dengan rincian"]
  BL --> EX["Alasan dan tindakan lanjutan"]
  PV --> EX
  LY --> EX
  SC --> EX
```

### D08 — Pembangkit peta persiapan
```mermaid
flowchart TD
  IN["Posting, kelayakan, templat, langkah panduan (opsional), tugas pengguna"] --> A["Pilih templat umum + templat sesuai jenis magang"]
  A --> B["Tambah tugas dari kriteria yang gagal"]
  B --> C["Tambah langkah dari panduan yang ditempel"]
  C --> D["Hitung tanggal: tenggat dikurangi lead time"]
  D --> E{"Tanggal kurang dari hari ini + 3?"}
  E -->|"ya"| F["Tandai mendesak"]
  E -->|"tidak"| G["Tugas normal"]
  F --> H["Simpan tugas, pertahankan tugas pengguna dan yang selesai"]
  G --> H
  H --> I["Tampilkan di jalur tenggat dan buat jadwal pengingat"]
```

### D09 — Status ekstraksi
```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> running: mulai
  running --> needs_review: selesai
  running --> failed: galat
  failed --> queued: ulangi
  needs_review --> needs_review: koreksi
  needs_review --> confirmed: konfirmasi
  confirmed --> [*]
```

### D10 — Status lamaran
```mermaid
stateDiagram-v2
  [*] --> saved
  saved --> preparing
  preparing --> ready
  ready --> applied
  applied --> interview
  interview --> result
  saved --> applied: langsung melamar
  preparing --> applied: langsung melamar
  interview --> applied: koreksi tahap
  result --> interview: koreksi salah klik
  saved --> withdrawn: arsipkan
  preparing --> withdrawn: arsipkan
  ready --> withdrawn: arsipkan
  applied --> withdrawn: tarik lamaran
  interview --> withdrawn: tarik lamaran
  withdrawn --> saved: pulihkan
```

### D11 — ERD
```mermaid
erDiagram
  USERS ||--o| PROFILES : memiliki
  USERS ||--o{ CONSENTS : memberi
  USERS ||--o{ EXTRACTIONS : menjalankan
  EXTRACTIONS ||--o{ EXTRACTION_CORRECTIONS : dikoreksi
  EXTRACTIONS ||--o| POSTINGS : menjadi
  USERS ||--o{ POSTINGS : menyimpan
  POSTINGS ||--o{ ELIGIBILITY_RUNS : dinilai
  POSTINGS ||--o| APPLICATIONS : dilamar
  APPLICATIONS ||--o{ TASKS : memiliki
  APPLICATIONS ||--o{ REMINDERS : dijadwalkan
  USERS ||--o{ PRACTICE_SESSIONS : berlatih
  PRACTICE_SESSIONS ||--o{ PRACTICE_TURNS : berisi
  USERS ||--o{ FEEDBACK : memberi
  USERS {
    uuid id PK
    string email
  }
  PROFILES {
    uuid user_id PK
    string university_name
    string program_name
    int semester
    numeric gpa
    string_array skills
    string_array documents_owned
  }
  CONSENTS {
    uuid id PK
    uuid user_id FK
    string purpose
    boolean granted
  }
  EXTRACTIONS {
    uuid id PK
    uuid user_id FK
    string doc_kind
    string text_hash
    string status
    string pipeline_version
    jsonb result
    numeric cost_usd
  }
  EXTRACTION_CORRECTIONS {
    uuid id PK
    uuid extraction_id FK
    string field
    jsonb new_value
  }
  POSTINGS {
    uuid id PK
    uuid user_id FK
    uuid extraction_id FK
    string title
    string job_type
    jsonb requirements
    date deadline
  }
  ELIGIBILITY_RUNS {
    uuid id PK
    uuid posting_id FK
    jsonb profile_snapshot
    jsonb result
    string engine_version
  }
  APPLICATIONS {
    uuid id PK
    uuid posting_id FK
    string status
    date deadline
  }
  TASKS {
    uuid id PK
    uuid application_id FK
    string title
    date due_date
    string status
    string source
  }
  REMINDERS {
    uuid id PK
    uuid application_id FK
    string kind
    date send_on
    timestamp sent_at
  }
  PRACTICE_SESSIONS {
    uuid id PK
    uuid user_id FK
    string scenario
    string style
    jsonb summary
  }
  PRACTICE_TURNS {
    uuid id PK
    uuid session_id FK
    int turn_index
    string role
  }
  FEEDBACK {
    uuid id PK
    uuid user_id FK
    string target_type
    boolean helpful
  }
```

### D12 — Kelas domain
```mermaid
classDiagram
  class Evidence { +string quote +int start +int end }
  class Field~T~ { +T value +string status +float confidence +Evidence[] evidence }
  class JobRequirements { +Field position +Field deadline +Field min_semester +Field min_gpa +Field required_documents +Field required_skills }
  class ExtractionPipeline { +run(text) JobRequirements +tier1_rules(text) +tier2_ner(text) +tier3_llm(text, missing) }
  class LLMClient { <<interface>> +extract(schema, vars) dict +chat(messages, stream) }
  class Profile { +int semester +float gpa +string[] skills +string[] documents_owned }
  class EligibilityEngine { <<service>> +evaluate(profile, req, weights) EligibilityResult }
  class EligibilityResult { +string overall +CriterionResult[] criteria +float skill_score +string engine_version }
  class CriterionResult { +string criterion +string kind +string status +string reason_code +string action_code }
  class PlanGenerator { <<service>> +generate(posting, eligibility, templates, guide, user_tasks) Task[] }
  class Task { +string title +date due_date +string status +string source }
  Field --> Evidence
  JobRequirements --> Field
  ExtractionPipeline --> JobRequirements
  ExtractionPipeline ..> LLMClient : tier 3 saja
  EligibilityEngine --> EligibilityResult
  EligibilityEngine ..> Profile
  EligibilityEngine ..> JobRequirements
  EligibilityResult --> CriterionResult
  PlanGenerator --> Task
```

### D13 — Deployment dan CI/CD
```mermaid
flowchart LR
  DEV["Laptop tim + agen (Antigravity, Hermes)"] --> GH["GitHub: cabang per tugas, PR kecil"]
  GH --> CI["GitHub Actions: lint, tipe, tes, eval smoke"]
  CI -->|"main"| STG["Staging"]
  CI -->|"tag"| PRD["Produksi"]
  subgraph PRD2["Produksi (Singapura)"]
    V["Vercel: web"]
    F["Fly.io atau Render: API container"]
    S["Supabase: Postgres, Auth, Storage"]
  end
  PRD --> V
  PRD --> F
  F --> S
  V --> S
  F --> SEN["Sentry"]
  V --> SEN
  F --> LLM["Penyedia LLM"]
  F --> MAIL["Layanan email"]
```

### D14 — Penanganan kegagalan
```mermaid
flowchart TD
  X1["Tautan tidak bisa dibuka"] --> R1["Minta pengguna menempel teks"]
  X2["Penyedia AI gagal atau lambat"] --> R2["Formulir manual berisi hasil Tier 1 dan 2"]
  X3["Keluaran AI tidak sesuai skema dua kali"] --> R3["Tandai perlu ditinjau, bidang kosong"]
  X4["Kutipan tidak ada di sumber"] --> R4["Bidang ambigu atau dikosongkan"]
  X5["Batas biaya harian tercapai"] --> R5["Jalankan Tier 1 dan 2 saja, pesan jelas"]
  X6["Profil belum diisi"] --> R6["Arahkan ke onboarding, status perlu_verifikasi"]
  X7["Database atau jaringan bermasalah"] --> R7["Simpan draf di browser, pesan ramah"]
  X8["Mikrofon ditolak atau tidak ada suara"] --> R8["Tawarkan jawab dengan mengetik"]
```

### D15 — Aliran data dan batas kepercayaan
```mermaid
flowchart LR
  subgraph B["Browser pengguna"]
    UI["UI, mikrofon (suara diproses di perangkat)"]
  end
  subgraph S["Server dan Supabase"]
    API["API"]
    DB[("Database")]
  end
  subgraph T["Pihak ketiga"]
    LLM["Penyedia LLM"]
    MAIL["Layanan email"]
  end
  UI -->|"teks lowongan, teks jawaban latihan"| API
  UI -->|"profil, papan, tugas (RLS)"| DB
  API -->|"hasil, kelayakan (service role)"| DB
  API -->|"hanya teks lowongan dan teks jawaban, PII dihapus"| LLM
  API -->|"alamat email dan teks pengingat"| MAIL
  DB -. "profil tidak pernah ke LLM" .-> LLM
```

### D16 — Sekuens masuk (magic link)
```mermaid
sequenceDiagram
  actor M as Mahasiswa
  participant W as Web
  participant A as Supabase Auth
  participant E as Email
  participant P as API
  M->>W: masukkan email
  W->>A: signInWithOtp
  A->>E: kirim tautan masuk
  E-->>M: email berisi tautan
  M->>W: buka tautan di /auth/callback
  W->>A: tukar kode menjadi sesi
  A-->>W: sesi dan JWT
  W->>P: panggilan engine dengan Bearer JWT
  P->>P: verifikasi JWT lewat JWKS, ambil user id
  P-->>W: respons
```

### D17 — Sekuens pengingat tenggat
```mermaid
sequenceDiagram
  participant C as pg_cron
  participant A as API internal
  participant D as Database
  participant E as Layanan email
  C->>A: POST /internal/cron/reminders (x-cron-secret)
  A->>D: pilih reminders jatuh tempo, aplikasi belum applied, consent aktif
  loop untuk tiap pengingat
    A->>E: kirim email
    E-->>A: hasil
    A->>D: set sent_at atau simpan error
  end
  A-->>C: 200
```

### D18 — Sekuens Ruang Latihan
```mermaid
sequenceDiagram
  actor M as Mahasiswa
  participant W as Web (ASR, TTS, avatar)
  participant A as API
  participant L as Penyedia LLM
  M->>W: pilih situasi dan gaya
  W->>A: POST /practice/sessions
  A->>L: persona dan bank pertanyaan
  L-->>A: pertanyaan pertama
  A-->>W: session_id dan pertanyaan
  W-->>M: karakter bertanya (TTS, gerak bibir)
  loop 3 pertanyaan inti
    M->>W: menjawab dengan suara
    W->>W: ASR jadi teks, hitung tempo, jeda, kata pengisi
    W->>A: POST /turns (teks dan metrik)
    A->>L: riwayat singkat dan jawaban
    L-->>A: pertanyaan berikutnya (stream)
    A-->>W: token dan done
    W-->>M: karakter bertanya lagi
  end
  W->>A: POST /finish
  A->>L: rubrik struktur jawaban
  L-->>A: JSON rubrik
  A-->>W: rangkuman
  W-->>M: tempo, jeda, kata pengisi, struktur, saran
```

### D19 — Mesin status Ruang Latihan
```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> asking: mulai sesi
  asking --> waiting_for_user: pertanyaan selesai
  waiting_for_user --> listening: mikrofon aktif
  listening --> thinking: hening atau selesai menjawab
  thinking --> asking: pertanyaan berikutnya
  thinking --> finished: pertanyaan habis
  listening --> waiting_for_user: tidak ada suara
  finished --> [*]
```

### D20 — Aktivitas ekstraksi dan koreksi
```mermaid
flowchart TD
  subgraph Mahasiswa
    A1["Tempel lowongan"] --> A2["Tinjau hasil"]
    A2 --> A3{"Ada yang keliru?"}
    A3 -->|"ya"| A4["Koreksi bidang"]
    A4 --> A2
    A3 -->|"tidak"| A5["Konfirmasi"]
  end
  subgraph Web
    W1["Kirim ke API"] --> W2["Tampilkan hasil dengan kutipan"]
  end
  subgraph API
    B1["Validasi input, cek cache"] --> B2{"Ada di cache?"}
    B2 -->|"ya"| B5["Kembalikan hasil"]
    B2 -->|"tidak"| B3["Jalankan pipeline"]
    B3 --> B4["Validasi skema, simpan hasil"]
    B4 --> B5
    B6["Simpan sebagai posting dan catat koreksi"]
  end
  A1 --> W1 --> B1
  B5 --> W2 --> A2
  A5 --> B6
```

### D21 — Alur evaluasi AI
```mermaid
flowchart LR
  G["Golden set terkunci (hash)"] --> P["Pipeline versi tertentu"]
  P --> H["Harness: bandingkan dengan label"]
  H --> M["Metrik: F1, halusinasi, biaya, latensi"]
  M --> R["Laporan berversi"]
  R --> D{"Lolos ambang?"}
  D -->|"ya"| U["Pakai jalur ini"]
  D -->|"tidak"| F["Perbaiki atau ganti jalur"]
  F --> P
```

### D22 — Alur pelabelan data
```mermaid
flowchart TD
  A["Kumpulkan lowongan publik"] --> B["Catat metadata"]
  B --> C["Bagi per organisasi"]
  C --> G1["Golden set: dua pelabel terpisah"]
  C --> T1["Data latih: pra-label LLM"]
  G1 --> G2["Hitung kappa"]
  G2 --> G3{"Kappa cukup?"}
  G3 -->|"tidak"| G4["Perbaiki pedoman, latih ulang pelabel"]
  G4 --> G1
  G3 -->|"ya"| G5["Adjudikasi selisih"]
  G5 --> G6["Kunci golden set (hash)"]
  T1 --> T2["Koreksi manusia"]
  T2 --> T3["Audit acak 10 persen"]
  T3 --> T4["Siap fine-tune"]
```

### D23 — Peta layar
```mermaid
flowchart LR
  S0["Beranda"] --> S2["Lembar bedah"]
  S2 --> S10["Masuk"]
  S10 --> S1["Onboarding profil"]
  S2 --> S3["Kelayakan"]
  S1 --> S3
  S3 --> S4["Peta persiapan"]
  S4 --> S5["Papan lamaran"]
  S5 --> S6["Latihan: pilih situasi"]
  S6 --> S7["Latihan: sesi"]
  S7 --> S8["Rangkuman latihan"]
  S0 --> S9["Akun, data, privasi"]
```

### D24 — Jadwal (relatif, sesuaikan tanggal)
```mermaid
gantt
  title Jadwal pelaksanaan (tanggal mulai contoh)
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Fondasi
  Fase 0 repo dan tooling          :f0, 2026-12-07, 3d
  Fase 1 autentikasi dan profil    :f1, after f0, 3d
  Fase 2 sistem desain             :f2, 2026-12-08, 5d
  section Engine
  Fase 3 ekstraksi Jalur A         :f3, after f0, 7d
  Fase 4 kelayakan                 :f4, after f3, 4d
  Fase 5 peta, papan, pengingat    :f5, after f4, 5d
  Fase 6 privasi dan keamanan      :f6, after f5, 3d
  section Paralel
  Fase 7 evaluasi dan Jalur B      :f7, 2026-12-10, 14d
  Fase 10 bukti PKM-KI             :f10, 2026-12-07, 28d
  section Tambahan
  Fase 8 tahap 1 Ruang Latihan     :f8a, after f6, 5d
  Fase 8 tahap 2 karakter 3D       :f8b, after f8a, 6d
  Fase 9 pengerasan dan rilis      :f9, after f6, 4d
```
