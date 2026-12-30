# Arsitektur Modular Auto-Portfolio Builder & Chatbot Co-Designer (`G3.4A`–`G3.4D`)

- **Tanggal:** 2026-12-30
- **Status:** Disetujui untuk eksekusi bertahap (4 Sub-Step Atomik `G3.4A`–`G3.4D`, diikuti `G3.5` PPTX)
- **Terkait:** `docs/adr/0017-auto-portfolio-builder-web-pdf-pptx.md`, `docs/16-pematangan-engine-dan-produk.md` Batch G3, Aturan Emas #1, #3, #6 (`AGENTS.md`), `design/portfolio-themes.css`

---

## 1. Masalah & Prinsip Rekayasa (*Why Constrained Modular Architecture?*)

Mahasiswa ingin kebebasan penuh menata portofolionya sendiri (gaya navbar, bentuk hero, pasangan font, gaya kartu proyek, gaya footer, urutan section, serta menyelipkan foto/dokumentasi di bagian mana saja), termasuk meminta perubahan gaya secara alami lewat **Asisten Chatbot INTERNSYNC**.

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
│  ──► parsePortfolioDesignIntent() ──► PortfolioDesignPatch (Zod)        │
│  ──► Live Bridge (CustomEvent + sessionStorage) + Undo 1-Klik           │
└────────────────────────────────────┬────────────────────────────────────┘
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Lapisan 3 — Studio Visual Customizer (`/portofolio`)                    │
│  Preset 3 Tema × 9 Palet · Tata Letak & Font · Susunan Section (↑/↓)    │
│  Blok Foto & Cerita Bebas (Kompresi Lokal <canvas>) · Undo Stack Lokal  │
└────────────────────────────────────┬────────────────────────────────────┘
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Lapisan 1 — Kontrak Data Terketik & Migrasi DB (`public.portfolios`)    │
│  `layout_config` (jsonb) + `custom_blocks` (jsonb) + Batas Ukuran Aman  │
│  Backward-compatible defaults bila `{}` / `[]` · RLS & Sanitasi UU PDP  │
└────────────────────────────────────┬────────────────────────────────────┘
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Lapisan 2 — Unified Modular Renderer (`PortfolioRenderer`)              │
│  Navbar(4) → Hero(4) → Marquee(on/off) → Ordered Sections + Blocks(4)   │
│  → Footer(3)  |  Identik di Editor, Fullscreen, `/p/[slug]`, & PDF A4   │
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

export type PortfolioProjectsStyle =
  | "gallery-alternating" // bingkai mat-board (FIG.01) bergantian kiri/kanan
  | "browser-grid"        // mockup jendela browser sorotan #1 + grid 2 kolom
  | "cutout-cards"        // kartu potongan sudut cekung SVG bergantian
  | "compact-list";       // baris indeks minimalis 1px hairline super cepat dipindai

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
  projects_style: PortfolioProjectsStyle;
  footer_style: PortfolioFooterStyle;
  show_marquee: boolean;
  section_order: PortfolioSectionRef[];
  hidden_sections: BuiltinSectionId[];
};
```

### 3.2 Skema `custom_blocks` (JSONB di `public.portfolios`, default `'[]'::jsonb`)

```ts
export type PortfolioBlockKind =
  | "photo-grid"       // Galeri 1–3 foto ber-caption (grid responsif otomatis)
  | "photo-split"      // 1 foto (posisi kiri/kanan) + judul & cerita singkat
  | "spotlight-banner" // 1 foto lebar penuh (16:9) + tajuk & keterangan
  | "quote-manifesto"; // Kutipan / prinsip kerja berukuran editorial besar

export type PortfolioBlockImage = {
  id: string;
  data_url: string; // Wajib lolos safeCoverDataUrl (hanya webp/jpeg/png, 0 SVG/XSS)
  caption: string;  // Maks 120 karakter
  alt: string;      // Maks 120 karakter (wajib aksesibilitas)
};

export type PortfolioCustomBlock = {
  id: string;              // `blk-<slug/rand>` unik
  kind: PortfolioBlockKind;
  eyebrow: string;         // Label pendek opsional (maks 40 karakter)
  title: string;           // Maks 120 karakter
  body: string;            // Maks 480 karakter
  align: "left" | "right"; // Khusus `photo-split`
  images: PortfolioBlockImage[]; // Maks 3 foto per blok (maks 1 untuk split/banner, 0 untuk quote)
};
```

### 3.3 Pagar Keamanan, Performa & Kompatibilitas Mundur
1. **Default Otomatis per Template (0 Breaking Change):** Baris lama di Supabase dengan `layout_config = '{}'` otomatis dipetakan ke setelan asli temanya (*Editorial Atelier* → `minimal` + `split-arch` + `editorial-serif` + `gallery-alternating` + `inverted-curve`; *Studio Grid* → `minimal` + `swiss-card` + `modern-geometric` + `browser-grid` + `card-cta`; *Midnight Craft* → `floating-pill` + `cutout-showcase` + `modern-geometric` + `cutout-cards` + `inverted-curve`).
2. **Batas Kuota Blok & Gambar (Anti-Payload Bengkak):**
   - Maksimal **6 blok kustom** per portofolio, maksimal **12 foto total** lintas blok.
   - Setiap gambar dikompresi 100% lokal via `<canvas>` ke WebP/JPEG (`≤ 220 KB`/foto untuk blok galeri, menolak SVG/script), dan validasi total ukuran payload sebelum `upsert` Supabase agar muatan `/p/[slug]` tetap cepat.
3. **Isolasi Font & Warna (`check:tokens: OK`):**
   - Font baru (`Fraunces` dan `Plus Jakarta Sans`) dimuat lewat `next/font/google` di `apps/web/app/layout.tsx` (0 dependensi npm baru, 0 permintaan ke CDN luar saat runtime selain pengoptimalan bawaan Next.js).
   - Aturan `data-pf-font="..."` dan variasi warna seluruh blok kustom tetap 100% dikendalikan lewat `--pf-*` di `design/portfolio-themes.css` (0 hex mentah di `apps/web`).

---

## 4. Desain Chatbot Portfolio Co-Designer (`Lapisan 4` — `G3.4D`)

### 4.1 Cara Kerja Tektokan Real-Time (Multi-Giliran)
1. **Intent Baru #16: `customize_portfolio`** di `apps/web/lib/assistant/action-protocol.ts` & `local-engine.ts`:
   - Mendeteksi permintaan desain portofolio berbahasa santai Indonesia (*"ubah porto jadi gelap elegan"*, *"ganti fontnya ke serif klasik"*, *"navbarnya bikin melayang dong"*, *"hero bikin rata tengah"*, *"footernya simpel aja"*, *"sembunyiin pengalaman"*, *"pindahin skill ke atas"*, *"tambahin blok galeri foto"*, *"kasih gaya porto yg cocok buat anak DKV / IT / marketing / keuangan"*).
   - **0 Pengiriman PII:** parser berjalan 100% lokal di browser. Jika pengguna bertanya konsultasi umum tentang isi portofolio (*"proyek apa yang bagus ditaruh buat magang data?"*), tetap diarahkan mulus ke alur konsultasi biasa tanpa mengirim profil.
2. **Kurator Preset Berdasarkan Bidang / Mood:**
   - *"anak DKV / desain / kreatif / seni"* → `editorial-atelier` (`terracotta`) + `editorial-serif` + `split-arch` + `gallery-alternating` + `inverted-curve`.
   - *"anak IT / software / data / formal HR / rapi"* → `studio-grid` (`cobalt`) + `modern-geometric` + `swiss-card` + `browser-grid` + `card-cta`.
   - *"gelap elegan / mewah / frontend / multimedia / 3D / game"* → `midnight-craft` (`champagne` / `sky`) + `modern-geometric` + `cutout-showcase` + `cutout-cards` + `inverted-curve`.
   - *"minimalis / bersih / ringkas / simpel"* → `studio-grid` (`teal`) + `navbar_style: minimal` + `projects_style: compact-list` + `footer_style: minimal-line` + `show_marquee: false`.
3. **Jembatan Real-Time + Undo 1-Klik (`apps/web/lib/portfolio/design-bridge.ts`):**
   - Menyimpan *snapshot* `layout_config` + `template_id` + `accent_theme` + `custom_blocks` sebelumnya sebelum menerapkan patch.
   - Bila mahasiswa sudah berada di `/portofolio`, pratinjau langsung berubah seketika lewat `CustomEvent("internsync:portfolio:apply-design")`.
   - Bila mahasiswa berada di `/beranda` atau halaman lain, patch dititipkan lewat `sessionStorage` (aman terhadap React 19 Strict Mode) lalu otomatis membuka `/portofolio` dan menerapkannya.
   - Balon balasan Chatbot menampilkan ringkasan perubahan yang diterapkan + tombol **Batalkan gaya ini (Undo)** untuk memulihkan tampilan sebelumnya dalam 1 klik!

---

## 5. Rencana Eksekusi Atomik (5 Sub-Step Berurutan — 1 Cabang = 1 PR)

Setiap sub-step wajib lulus `check:tokens`, `tsc --noEmit`, `eslint`, unit/component tests, Playwright Desktop/Mobile (`axe=0`, `ovX=0` untuk UI), dan 16/16 CI hijau sebelum lanjut ke sub-step berikutnya:

| Sub-Step | Cabang & Kode | Fokus Pekerjaan | Kriteria Selesai |
|---|---|---|---|
| **G3.4A** | `feat/g3-4a-portfolio-modular-schema-fonts` (`MAT-28E1`) | Migrasi `layout_config` & `custom_blocks` di `public.portfolios` (+ Cloud push, `schema/001_init.sql`, `database.types.ts`, `export_service.py`, tes RLS); tambah `Fraunces` & `Plus Jakarta Sans` + 4 CSS `data-pf-font` di `portfolio-themes.css`; skema Zod, resolver default mundur-kompatibel, fungsi mutasi murni (`applyPortfolioDesignPatch`, `reorderPortfolioSection`, `addCustomBlock`), kompresor foto galeri, + unit tes lengkap. | Migrasi aktif di Cloud; semua fungsi mutasi & validasi lulus unit tes; 16/16 CI hijau. |
| **G3.4B** | `feat/g3-4b-modular-portfolio-renderer-blocks` (`MAT-28E2`) | Bangun **Unified Modular Renderer**: `PortfolioNavbar` (4 gaya), `PortfolioHero` (4 gaya), `PortfolioProjects` (4 gaya), `PortfolioExperience`, `PortfolioSkills`, `PortfolioCustomBlock` (4 bentuk blok foto/cerita), & `PortfolioFooter` (3 gaya) dengan dukungan penuh 3 tema × 9 palet × 4 font, bekerja identik di `/portofolio`, Fullscreen, `/p/[slug]`, & cetak PDF A4. | 100% kombinasi varian bersih tanpa overflow di Desktop `1440px`, Mobile `390px`, & PDF print; `axe=0`; 16/16 CI hijau. |
| **G3.4C** | `feat/g3-4c-portfolio-studio-customizer-ui` (`MAT-28E3`) | Upgrade `/portofolio` Studio Editor: tab **Tata Letak & Font** (pemilih visual Navbar, Hero, Font, Proyek, Footer, saklar Marquee), tab **Susunan & Foto** (naik/turun urutan section, tampil/sembunyikan section, **+ Tambah Blok Foto / Cerita** dengan unggah multi-foto lokal + caption + align kiri/kanan), tombol **Undo 1-klik** di bilah editor, & simpan penuh `layout_config` + `custom_blocks` ke Supabase. | Mahasiswa bisa merakit layout kustom & menambah foto di posisi mana saja lalu menyimpan & melihat hasilnya live di `/p/[slug]` & PDF; Playwright `axe=0`, `ovX=0`; 16/16 CI hijau. |
| **G3.4D** | `feat/g3-4d-chatbot-portfolio-codesigner` (`MAT-28F`) | Tambah **Intent #16 `customize_portfolio`** + parser bahasa santai Indonesia & kurator preset bidang/mood di Asisten INTERNSYNC; bangun *live design bridge* ke `/portofolio` (dukungan multi-giliran & auto-buka dari halaman lain) + tombol **Batalkan gaya ini (Undo)** di balon chat; unit tes NLP & Playwright E2E tektokan desain. | Mahasiswa bisa mengetik santai di Chatbot → pratinjau portofolio berubah seketika + Undo 1-klik bekerja; 0 data profil keluar ke LLM; 16/16 CI hijau. |
| **G3.5** | `feat/g3-5-portfolio-pptx-export` (`MAT-28D`, penutup G3) | ADR `0018` (`pptxgenjs` lazy-loaded) + generator slide `.pptx` 100% lokal di browser mengikuti tema, palet, proyek, & foto blok kustom portofolio + tombol **Unduh PPTX** di `/portofolio` & `/p/[slug]`. | File `.pptx` valid terunduh 100% lokal, siap diedit di PowerPoint/Canva; 16/16 CI hijau. |
