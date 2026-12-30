# ADR 0018 — `pptxgenjs` (Lazy-Loaded Client-Side) untuk Ekspor Slide Portofolio `.pptx`

- **Tanggal:** 2026-12-30
- **Status:** Diterima
- **Tingkat Perubahan (`docs/14`):** Tingkat B (Penambahan 1 dependensi web teruji sesuai Aturan Emas #6)
- **Terkait:** Aturan Emas #3 & #6 (`AGENTS.md`), `docs/adr/0017-auto-portfolio-builder-web-pdf-pptx.md`, `docs/17-arsitektur-modular-portfolio-dan-codesigner.md`, `docs/16-pematangan-engine-dan-produk.md` Batch `G3.5` (`MAT-28D`)

## Konteks
Selain tautan web publik `/p/[slug]` dan PDF Vektor 1-klik (`G3.3`), banyak mahasiswa Indonesia (khususnya non-IT, bisnis, pemasaran, desain, dan pendaftar studi kasus magang) membutuhkan file **presentasi PowerPoint (`.pptx`)** yang bisa langsung diedit ulang di Microsoft PowerPoint, Google Slides, atau Canva tanpa menyusun ulang dari nol.

Pembuatan `.pptx` di sisi server akan membebani RAM/CPU API sekaligus mengharuskan pengiriman draf portofolio (termasuk foto & data draf privat yang belum dipublikasikan) ke server.

## Keputusan
1. Menambahkan **`pptxgenjs`** (pustaka OpenXML `.pptx` TypeScript/JavaScript yang matang, berlisensi MIT, tanpa layanan eksternal) pada `apps/web/package.json`.
2. **100% Client-Side & Lazy-Loaded (`dynamic import`):** `pptxgenjs` hanya dimuat lewat `await import("pptxgenjs")` tepat ketika pengguna menekan tombol **Unduh PPTX**, sehingga **0 KB ditambahkan ke bundle halaman awal** (`/`, `/beranda`, `/portofolio`, `/p/[slug]`).
3. **100% Patuh Aturan Emas #3 & UU PDP:** seluruh perakitan slide `.pptx` berlangsung lokal di browser dari `PublicPortfolioView` yang sudah melewati sanitasi opt-in `sanitizePublicPortfolio()` (IPK & email tetap tersembunyi kecuali diaktifkan eksplisit oleh mahasiswa).
4. **Isolasi Palet Warna (`design/portfolio-palettes.json`):** seluruh 9 palet warna studio untuk PPTX disimpan di luar `apps/web` (`design/portfolio-palettes.json`, selaras 1:1 dengan `design/portfolio-themes.css`) sehingga `check:tokens` tetap 100% bersih tanpa warna hex mentah di `apps/web`.
5. **Batas Karakter Terkendali & Paritas Modular:** setiap slot teks pada slide dibatasi ketat agar tidak meluap, dan urutan slide mengikuti `layout_config.section_order`, `hidden_sections`, proyek, pengalaman, keterampilan, serta kelima jenis `custom_blocks` (termasuk foto galeri & sertifikat terkompresi lokal).

## Alternatif yang Ditolak
- **Render `.pptx` di FastAPI (`python-pptx`):** mewajibkan pengiriman draf privat + gambar base64 lintas jaringan dan menambah beban server API.
- **Konversi screenshot kanvas menjadi gambar di slide:** teks tidak dapat diedit ulang di PowerPoint/Canva dan buram saat diperbesar.

## Konsekuensi
- Mahasiswa dapat mengunduh portofolio dalam 3 format lengkap: **Web Publik (`/p/[slug]`)**, **PDF Vektor 1-Klik**, dan **PPTX Slide Editable**.
- Pengujian `pnpm --filter web audit` / CI `pnpm-audit` dan `next build` tetap wajib hijau 100%.
