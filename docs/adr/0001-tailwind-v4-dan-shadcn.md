# 0001 — Tailwind CSS v4 + shadcn/ui (Radix) dengan token dari `design/tokens.css`

- Tanggal: 2026-12-15
- Status: diputuskan
- Konteks: `docs/10` 0.2 semula mengasumsikan `tailwind.config.ts` + `design/tailwind.preset.ts`. Scaffold resmi
  (`create-next-app` 16.5.1) memakai Tailwind 4.3.3 tanpa `tailwind.config.ts`/PostCSS (plugin
  `@tailwindcss/turbopack`, `@import "tailwindcss"` + `@theme` di CSS).
- Opsi yang dipertimbangkan:
  - A. `@config` memuat `design/tailwind.preset.ts` sebagai config legacy — dekat dokumen lama, tetapi jalur
    kompatibilitas yang tidak idiomatik di v4.
  - B. Impor `design/tokens.css` sebagai satu-satunya sumber, petakan ke utilitas lewat `@theme inline` di
    `app/globals.css`; preset lama tidak dipakai.
- Keputusan: **Opsi B**, dengan shadcn/ui diinisialisasi non-interaktif (`-b radix -p nova -y --no-monorepo`)
  dan seluruh warna semantik shadcn dipetakan ke token resmi; blok `.dark` dihapus (mode gelap tidak ada di MVP,
  `docs/11` B7).
- Alasan: satu sumber token tanpa salinan, sesuai Tailwind v4, dan komponen shadcn tetap dapat dipakai tanpa
  menambah warna di luar palet.
- Konsekuensi: dependensi tambahan dari shadcn/`shadcn` CLI (`radix-ui`, `class-variance-authority`,
  `tw-animate-css`, paket `shadcn` untuk `shadcn/tailwind.css`, `cn`); `design/tailwind.preset.ts` hanya rujukan;
  dokumen `02` §4/§5, `06` §1, `10` 0.2 diperbarui; komponen wajib memakai utilitas token (tanpa hex).
- Dokumen yang diperbarui: `docs/02-arsitektur.md`, `docs/06-ui-ux-desain.md`, `docs/10-rencana-eksekusi.md`,
  `CHANGELOG.md`.
