# Arsitektur Modular Auto-Portfolio Builder & Chatbot Co-Designer (`G3.4A`–`G3.4D`)

- **Tanggal:** 2026-12-30 *(diperkuat dengan 6 pagar rekayasa & UX anti-celah)*
- **Status:** Terkunci & siap dieksekusi bertahap (4 Sub-Step Atomik `G3.4A`–`G3.4D`, diikuti `G3.5` PPTX)
- **Terkait:** `docs/adr/0017-auto-portfolio-builder-web-pdf-pptx.md`, `docs/16-pematangan-engine-dan-produk.md` Batch G3, Aturan Emas #1, #3, #6 (`AGENTS.md`), `design/portfolio-themes.css`

---

## 1. Masalah & Prinsip Rekayasa (*Why Constrained Modular Architecture?*)

Mahasiswa ingin kebebasan penuh menata portofolionya sendiri (gaya navbar, bentuk hero, pasangan font, gaya sudut, gaya proyek, gaya pengalaman, gaya keterampilan, gaya footer, urutan section, serta menyelipkan foto/sertifikat/cerita di bagian mana saja), termasuk berdiskusi dan meminta perubahan gaya secara alami lewat **Asisten Chatbot INTERNSYNC**.

Namun, ada **dua jebakan fatal** pada *website builder* pada umumnya:
1. **Kanvas *freeform drag-and-drop* (X/Y bebas) / HTML mentah dari LLM:** 90% pengguna non-IT menghasilkan tata letak miring, kontras warna gagal WCAG AA, meluap di layar HP (`390px`), rentan XSS, dan berantakan saat diekspor ke PDF.
2. **Mengirim profil/CV mahasiswa ke LLM eksternal untuk menulis kode halaman:** melanggar **Aturan Emas #3** dan UU PDP.

**Solusi Arsitektur INTERNSYNC — *Constrained Design-Token AST + Deterministic Block Engine*:**
- **0% HTML/CSS mentah disimpan atau dieksekusi.** Seluruh kustomisasi direpresentasikan sebagai token terketik (`layout_config`) dan blok data tervalidasi Zod (`custom_blocks`) di kolom `jsonb` Supabase.
- **Setiap varian komponen sudah lolos standar studio** (Desktop `1440px`, Mobile `390px`, WCAG AA ≥ 4,5:1, dan cetak PDF A4) sehingga kombinasi apa pun yang dirakit mahasiswa atau Chatbot tetap rapi, elegan, dan tidak pernah rusak.
- **Single Source of Truth Renderer:** Studio Preview (`/portofolio`), Pratinjau Layar Penuh, Web Publik (`/p/[slug]`), dan Export PDF Vektor (`@media print`) merender tepat komponen `<PortfolioRenderer />` yang sama.
- **100% Patuh Aturan Emas #1 & #3:** Chatbot Co-Designer menerjemahkan bahasa santai mahasiswa menjadi `PortfolioDesignPatch` tervalidasi **100% secara lokal di browser (< 5 ms, `$0`, 0 data pribadi dikirim keluar)**, lengkap dengan **Undo 1-klik** di dalam jendela obrolan maupun di bilah Editor.

---

## 2. Arsitektur 4 Lapisan Sistem

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Lapisan 4 — Chatbot Portfolio Co-Designer (Intent #16, 100% Lokal)      │
│  "gelap elegan, font serif, navbar melayang, tambahin galeri di atas"   │
│  Membaca snapshot desain aktif (0 PII) ──► parsePortfolioDesignIntent() │
│  ──► PortfolioDesignPatch (Zod) / 3 Kartu Preset Gaya (bila ambigu)     │
│  ──► Live Bridge (CustomEvent + sessionStorage) + Undo 1-Klik           │
└────────────────────────────────────┬────────────────────────────────────┘
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Lapisan 3 — Studio Visual Customizer (`/portofolio`)                    │
│  Preset 3 Tema × 9 Palet · Tata Letak, Font & Sudut · Susunan (↑/↓)     │
│  5 Jenis Blok Bebas (Foto/Cerita/Sertifikat) · Auto-Scroll Preview      │
│  Meteran Kapasitas Media (≤ 1,5 MB) · Riwayat Undo Stack Lokal          │
└────────────────────────────────────┬────────────────────────────────────┘
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Lapisan 1 — Kontrak Data Terketik & Migrasi DB (`public.portfolios`)    │
│  `layout_config` (jsonb) + `custom_blocks` (jsonb) + Kuota Ukuran Ketat │
│  Backward-compatible defaults bila `{}` / `[]` · RLS & Sanitasi UU PDP  │
└────────────────────────────────────┬────────────────────────────────────┘
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Lapisan 2 — Unified Modular Renderer (`PortfolioRenderer`)              │
│  Navbar(4) → Hero(4) → Marquee(on/off) → Ordered Sections + Blocks(5)   │
│  (Projects 4 · Experience 3 · Skills 3 · CustomBlocks 5) → Footer(3)    │
│  Identik di Editor, Fullscreen, `/p/[slug]`, PDF A4, & PPTX (G3.5)      │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Kontrak Data & Pagar Keamanan (`Lapisan 1`)

### 3.1 Skema `layout_config` (JSONB di `public.portfolios`, default `'{}'::jsonb`)

```ts
export type PortfolioNavbarStyle =
  | "minimal"       // 1 baris editorial bersih (logo kiri, tautan tengah, CTA kanan)
  | "floating-pill" // kapsul melayang modern bergaya Awwwards
  | "centered"      // nama/logo simetris tengah bergaya publikasi mewah
  | "hidden";       // tanpa navbar atas (fokus penuh ke hero & cocok gaya CV/poster)

export type PortfolioHeroStyle =
  | "split-arch"          // 2 kolom asimetris teks kiri + bingkai Organic Arch kanan
  | "swiss-card"          // kartu arsitektural 1px + pita spesifikasi 4 sel di bawah
  | "cutout-showcase"     // panggung dramatis dengan SVG Inverted-Corner Cutout
  | "centered-spotlight"; // judul besar + potret/monogram rata tengah simetris

export type PortfolioFontPair =
  | "editorial-serif"   // Instrument Serif + Public Sans + IBM Plex Mono
  | "modern-geometric"  // Sora + Public Sans + IBM Plex Mono
  | "warm-creative"     // Fraunces + Plus Jakarta Sans + IBM Plex Mono
  | "tech-mono";        // Sora + IBM Plex Mono (aksen teknis terukur)

export type PortfolioCornerStyle =
  | "sharp"    // sudut arsitektural tegas (4–8px)
  | "balanced" // sudut studio proporsional (14–20px, bawaan)
  | "soft";    // sudut organik lembut (22–28px)

export type PortfolioProjectsStyle =
  | "gallery-alternating" // bingkai mat-board (FIG.01) bergantian kiri/kanan
  | "browser-grid"        // mockup jendela browser sorotan #1 + grid 2 kolom
  | "cutout-cards"        // kartu potongan sudut cekung SVG bergantian
  | "compact-list";       // baris indeks minimalis 1px hairline super cepat dipindai

export type PortfolioExperienceStyle =
  | "ledger"   // daftar editorial garis tipis 1px
  | "timeline" // rel vertikal dengan penanda aksen
  | "cards";   // grid kartu pengalaman ringkas 2 kolom

export type PortfolioSkillsStyle =
  | "pills"        // pil melengkung rapi
  | "matrix-grid"  // kotak matriks 1px arsitektural
  | "minimal-list";// baris teks mono terstruktur tanpa kotak berlebih

export type PortfolioFooterStyle =
  | "inverted-curve" // transisi kurva SVG masuk blok warna terbalik + wordmark besar
  | "card-cta"       // kartu ajakan kolaborasi rapi dengan tombol kontak
  | "minimal-line";  // garis tipis 1 baris super ringkas

export type BuiltinSectionId = "projects" | "experience" | "skills";
// Urutan dapat mencampur built-in section & blok kustom ("block:<id>")
export type PortfolioSectionRef = BuiltinSectionId | `block:${string}`;

export type PortfolioLayoutConfig = {
  navbar_style: PortfolioNavbarStyle;
  hero_style: PortfolioHeroStyle;
  font_pair: PortfolioFontPair;
  corner_style: PortfolioCornerStyle;
  projects_style: PortfolioProjectsStyle;
  experience_style: PortfolioExperienceStyle;
  skills_style: PortfolioSkillsStyle;
  footer_style: PortfolioFooterStyle;
  show_marquee: boolean;
  section_order: PortfolioSectionRef[];
  hidden_sections: BuiltinSectionId[];
};
```

### 3.2 Skema `custom_blocks` (JSONB di `public.portfolios`, default `'[]'::jsonb`)

Mendukung penuh mahasiswa **IT maupun Non-IT** (Hukum, Komunikasi, Akuntansi, Manajemen, Psikologi, Pendidikan, Desain):

```ts
export type PortfolioBlockKind =
  | "photo-grid"       // Galeri 1–3 foto ber-caption (grid responsif otomatis)
  | "photo-split"      // 1 foto (posisi kiri/kanan) + judul & cerita singkat
  | "spotlight-banner" // 1 foto lebar penuh (16:9) + tajuk & keterangan
  | "quote-manifesto"  // Kutipan / prinsip kerja berukuran editorial besar
  | "achievements";    // Sertifikat, penghargaan, beasiswa & lomba (maks 6 item, foto opsional)

export type PortfolioBlockImage = {
  id: string;
  data_url: string; // Wajib lolos safeCoverDataUrl (hanya webp/jpeg/png, 0 SVG/XSS)
  caption: string;  // Maks 120 karakter
  alt: string;      // Maks 120 karakter (wajib aksesibilitas)
};

export type PortfolioAchievementItem = {
  id: string;
  title: string;             // Mis. "Juara 1 Lomba Karya Tulis Ilmiah Nasional"
  issuer: string;            // Mis. "Kemendikbudristek"
  year: string;              // Mis. "2026"
  credential_url?: string;   // Tautan bukti opsional (wajib lolos safePortfolioUrl)
  image_data_url?: string | null; // Foto sertifikat/lencana opsional terkompresi lokal
};

export type PortfolioCustomBlock = {
  id: string;              // `blk-<slug/rand>` unik
  kind: PortfolioBlockKind;
  eyebrow: string;         // Label pendek opsional (maks 40 karakter)
  title: string;           // Maks 120 karakter
  body: string;            // Maks 480 karakter
  align: "left" | "right"; // Khusus `photo-split`
  images: PortfolioBlockImage[]; // Maks 3 foto (`photo-grid`), 1 (`photo-split`/`spotlight-banner`)
  achievements?: PortfolioAchievementItem[]; // Khusus `achievements` (maks 6 item)
};
```

### 3.3 Pagar Keamanan, Performa 4G & Kompatibilitas Mundur
1. **Default Otomatis per Template (0 Breaking Change):** Baris lama di Supabase dengan `layout_config = '{}'` otomatis dipetakan ke setelan asli temanya:
   - `editorial-atelier` → `minimal` + `split-arch` + `editorial-serif` + `balanced` + `gallery-alternating` + `ledger` + `pills` + `inverted-curve`.
   - `studio-grid` → `minimal` + `swiss-card` + `modern-geometric` + `sharp` + `browser-grid` + `ledger` + `matrix-grid` + `card-cta`.
   - `midnight-craft` → `floating-pill` + `cutout-showcase` + `modern-geometric` + `soft` + `cutout-cards` + `timeline` + `pills` + `inverted-curve`.
2. **Aturan Prioritas Patch (`applyPortfolioDesignPatch` — Anti-Timpa 1 Kalimat):**
   - Bila patch mengandung `template_id` **bersamaan** dengan override eksplisit (mis. *"ganti tema gelap elegan tapi fontnya tetap serif"*), resolver **WAJIB** menerapkan default `template_id` lebih dulu (hanya jika `reset_layout_to_template === true`), lalu menimpa semua slot eksplisit (`font_pair`, `navbar_style`, `hero_style`, `experience_style`, `skills_style`, `footer_style`, `corner_style`, dll.) di atasnya sehingga permintaan multi-atribut tidak pernah saling menghapus.
3. **Batas Kuota Media Ketat & Performa LCP `/p/[slug]` (Anti-Lemot di 4G):**
   - Maksimal **6 blok kustom** per portofolio, maksimal **12 gambar total** lintas blok & prestasi.
   - Target kompresi lokal `<canvas>` WebP/JPEG pintar:
     - **Avatar profil:** ≤ `80 KB` (`maxSide 560px`)
     - **Cover proyek:** ≤ `160 KB` (`maxWidth 1024px`)
     - **Foto blok galeri / sertifikat:** ≤ `120 KB` (`maxWidth 960px`, WebP quality `0.76` → fallback JPEG `0.72`)
   - **Batas keras total muatan media per portofolio: ≤ `1,5 MB`** (dihitung deterministik via `estimatePortfolioMediaBytes(draft)`), ditampilkan lewat **indikator kapasitas media** ringan di editor (*"Kapasitas media lokal: 0,4 / 1,5 MB"*) dan menolak sopan sebelum `upsert` bila melampaui batas.
   - Seluruh `<img>` di bawah lipatan (*project covers* & *custom blocks*) wajib memakai `loading="lazy" decoding="async"`.
4. **Isolasi Font & Warna (`check:tokens: OK`):**
   - Font baru (`Fraunces` dan `Plus Jakarta Sans`) dimuat lewat `next/font/google` di `apps/web/app/layout.tsx` (0 dependensi npm baru).
   - Aturan `data-pf-font="..."` dan `data-pf-corner="..."` tetap 100% dikendalikan lewat `--pf-*` di `design/portfolio-themes.css` (0 hex mentah di `apps/web`).

---

## 4. Ergonomi Studio Editor (`Lapisan 3` — `G3.4C`)

1. **Sinkronisasi Auto-Scroll Editor ↔ Pratinjau (*Feel ala Framer*):**
   - Setiap section dan blok kustom di `PortfolioRenderer` memiliki jangkar stabil (`data-pf-section="hero" | "projects" | "experience" | "skills" | "footer" | "block:<id>"`).
   - Saat pengguna mengganti gaya atau mengklik tombol **Fokus pratinjau** pada section/blok tertentu di panel Editor kiri, panel Pratinjau kanan otomatis menggulir halus (`scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" })`) tepat ke bagian tersebut.
2. **Riwayat Undo Stack Lokal (Maks 20 Langkah):**
   - Setiap perubahan desain (baik manual dari Editor maupun dari Chatbot) mendorong *snapshot* sebelumnya ke *undo stack* lokal di `/portofolio`, sehingga tombol **Undo** di bilah editor memungkinkan eksperimen bebas tanpa takut merusak susunan.
3. **Paritas Penuh ke PDF Vektor & PPTX (`G3.5`):**
   - Setiap `PortfolioCustomBlock` (termasuk `photo-grid`, `photo-split`, `spotlight-banner`, `quote-manifesto`, dan `achievements`) wajib membawa kelas `.pf-avoid-break` agar foto/sertifikat tidak pernah terbelah di tengah batas halaman A4 PDF.
   - Ekspor **PPTX (`G3.5`)** membaca tepat `section_order`, `hidden_sections`, dan `custom_blocks` sehingga urutan slide & foto presentasi 100% selaras dengan versi web & PDF.

---

## 5. Desain Chatbot Portfolio Co-Designer (`Lapisan 4` — `G3.4D`)

### 5.1 Cara Kerja Tektokan Real-Time (Multi-Giliran, 0 PII Keluar)
1. **Intent Baru #16: `customize_portfolio`** di `apps/web/lib/assistant/action-protocol.ts` & `local-engine.ts`:
   - Mendeteksi permintaan desain portofolio berbahasa santai Indonesia (*"ubah porto jadi gelap elegan"*, *"ganti fontnya ke serif klasik"*, *"navbarnya bikin melayang dong"*, *"hero bikin rata tengah"*, *"pengalamannya bikin gaya timeline"*, *"sudut kartunya bikin tajam"*, *"footernya simpel aja"*, *"sembunyiin pengalaman"*, *"pindahin skill ke atas"*, *"tambahin blok galeri foto"*, *"tambahin bagian sertifikat lomba"*).
   - **0 Pengiriman PII:** parser berjalan 100% lokal di browser.
2. **Sadar Konteks Desain Aktif (Non-PII Snapshot):**
   - Saat mahasiswa berada di `/portofolio`, `PortfolioStudioClient` menerbitkan *snapshot* desain non-PII (`template_id`, `accent_theme`, `layout_config`, `project_count`, `block_count` — **tanpa nama/email/IPK/teks isi**) ke jembatan lokal agar Asisten bisa menjawab kontekstual (*"Saat ini kamu pakai Midnight Craft + Modern Geometric. Fontnya aku ubah ke Editorial Serif tanpa mengubah tema gelapmu!"*).
3. **Mode Kurator & Klarifikasi untuk Permintaan Ambigu:**
   - Bila mahasiswa mengetik permintaan umum/ambigu (*"bikin portoku lebih keren dong"*, *"aku anak akuntansi bingung pilih desain"*), Asisten tidak menebak sembarangan, melainkan menampilkan **3 Kartu Preset Gaya 1-Klik** langsung di dalam balon chat (*Editorial Hangat*, *Swiss Rapi HR*, *Gelap Kreatif*) — klik salah satu langsung menerapkan seluruh setelannya + **Undo 1-klik**!
   - Kurator preset otomatis juga mendukung kata kunci bidang/mood: *"DKV / desain / seni"*, *"IT / software / data / HR / akuntansi / hukum"*, *"gelap elegan / kreatif / 3D"*, *"minimalis / bersih / ringkas"*.
4. **Keamanan Publikasi & Jembatan Real-Time (`apps/web/lib/portfolio/design-bridge.ts`):**
   - Perubahan dari Chatbot **tidak pernah diam-diam menimpa halaman publik `/p/[slug]`** — pratinjau `/portofolio` langsung berubah seketika, menandai status `Belum disimpan`, menampilkan tombol **Batalkan gaya ini (Undo 1-klik)** di balon chat, dan mahasiswa tetap memegang kendali penuh menekan **Simpan portofolio** saat sudah puas.
   - Bila mahasiswa mengetik perintah dari halaman lain (`/beranda`), patch dititipkan lewat `sessionStorage` (aman terhadap React 19 Strict Mode) lalu otomatis membuka `/portofolio` dan menerapkannya.

---

## 6. Rencana Eksekusi Atomik (5 Sub-Step Berurutan — 1 Cabang = 1 PR)

Setiap sub-step wajib lulus `check:tokens`, `tsc --noEmit`, `eslint`, unit/component tests, Playwright Desktop/Mobile (`axe=0`, `ovX=0` untuk UI), dan 16/16 CI hijau sebelum lanjut ke sub-step berikutnya:

| Sub-Step | Cabang & Kode | Fokus Pekerjaan | Kriteria Selesai |
|---|---|---|---|
| **G3.4A** | `feat/g3-4a-portfolio-modular-schema-fonts` (`MAT-28E1`) | Migrasi `layout_config` & `custom_blocks` di `public.portfolios` (+ Cloud push, `schema/001_init.sql`, `database.types.ts`, `export_service.py`, tes RLS); tambah `Fraunces` & `Plus Jakarta Sans` + CSS `data-pf-font` & `data-pf-corner` di `portfolio-themes.css`; skema Zod lengkap (termasuk `experience_style`, `skills_style`, `corner_style`, blok ke-5 `achievements`), resolver default mundur-kompatibel, `applyPortfolioDesignPatch` (prioritas anti-timpa), `estimatePortfolioMediaBytes` (batas `≤ 1,5 MB`), kompresor foto galeri (`≤ 120 KB`), + unit tes lengkap. | Migrasi aktif di Cloud; semua mutator, batas kuota media, & validasi lulus unit tes; 16/16 CI hijau. |
| **G3.4B** | `feat/g3-4b-modular-portfolio-renderer-blocks` (`MAT-28E2`) | Bangun **Unified Modular Renderer**: `PortfolioNavbar` (4), `PortfolioHero` (4), `PortfolioProjects` (4), `PortfolioExperience` (3), `PortfolioSkills` (3), `PortfolioCustomBlock` (5 jenis: *Photo Grid*, *Photo Split*, *Spotlight Banner*, *Quote Manifesto*, *Achievements/Sertifikat*), & `PortfolioFooter` (3) dengan dukungan penuh 3 tema × 9 palet × 4 font × 3 sudut, atribut `data-pf-section`, `loading="lazy"`, & `.pf-avoid-break` untuk PDF A4. | 100% kombinasi varian bersih tanpa overflow di Desktop `1440px`, Mobile `390px`, `/p/[slug]`, & PDF print; `axe=0`; 16/16 CI hijau. |
| **G3.4C** | `feat/g3-4c-portfolio-studio-customizer-ui` (`MAT-28E3`) | Upgrade `/portofolio` Studio Editor: tab **Tata Letak & Font** (pemilih visual Navbar, Hero, Font, Sudut, Proyek, Pengalaman, Keterampilan, Footer, Marquee), tab **Susunan & Foto** (naik/turun urutan section, tampil/sembunyikan, **+ Tambah Blok** 5 jenis dengan unggah multi-foto lokal + caption + sertifikat), sinkronisasi **auto-scroll preview**, **indikator kapasitas media `≤ 1,5 MB`**, tombol **Undo 1-klik** (stack 20 langkah), & simpan penuh ke Supabase. | Mahasiswa bisa merakit layout kustom, menambah foto/sertifikat di mana saja, & menyimpan ke `/p/[slug]` + PDF; Playwright `axe=0`, `ovX=0`; 16/16 CI hijau. |
| **G3.4D** | `feat/g3-4d-chatbot-portfolio-codesigner` (`MAT-28F`) | Tambah **Intent #16 `customize_portfolio`** + parser bahasa santai Indonesia, baca snapshot desain non-PII, **3 Kartu Preset 1-Klik** saat ambigu, & kurator bidang/mood di Asisten INTERNSYNC; bangun *live design bridge* ke `/portofolio` (dukungan multi-giliran, auto-buka dari halaman lain, `dirty` aman, & tombol **Batalkan gaya ini (Undo)** di balon chat); unit tes NLP & Playwright E2E tektokan desain. | Mahasiswa bisa tektokan santai di Chatbot → pratinjau portofolio berubah seketika + Undo 1-klik bekerja; 0 PII keluar ke LLM; 16/16 CI hijau. |
| **G3.5** | `feat/g3-5-portfolio-pptx-export` (`MAT-28D`, penutup G3) | ADR `0018` (`pptxgenjs` lazy-loaded) + generator slide `.pptx` 100% lokal mengikuti tema, palet, `section_order`, `hidden_sections`, proyek, & blok foto/sertifikat kustom + tombol **Unduh PPTX** di `/portofolio` & `/p/[slug]`. | File `.pptx` valid terunduh 100% lokal, siap diedit di PowerPoint/Canva; 16/16 CI hijau. |
