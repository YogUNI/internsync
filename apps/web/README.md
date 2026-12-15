# apps/web — INTERNSYNC (Next.js)

Antarmuka web INTERNSYNC: Next.js (App Router) + TypeScript strict + Tailwind CSS v4 + shadcn/ui.

## Menjalankan

Dari root repo (disarankan, agar workspace pnpm terbaca):

```bash
pnpm install
pnpm --filter web dev      # http://localhost:3000
```

## Skrip

| Perintah | Isi |
|---|---|
| `pnpm --filter web dev` | server pengembangan |
| `pnpm --filter web build` | build produksi |
| `pnpm --filter web lint` | ESLint |
| `pnpm --filter web typecheck` | `tsc --noEmit` |
| `pnpm --filter web test` | Vitest |

## Lingkungan

Salin `apps/web/.env.example` menjadi `apps/web/.env.local`, lalu isi:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_API_URL`

Jangan pernah commit `.env.local` atau kunci rahasia. Service role key tidak boleh ada di web.

## Token desain

Sumber tunggal token: `design/tokens.css` (diimpor dari `app/globals.css`). Token dipetakan ke
utilitas Tailwind lewat `@theme inline` di `app/globals.css`; jangan menulis warna hex di komponen.
Tailwind v4 tidak memakai `tailwind.config.ts`; `design/tailwind.preset.ts` hanya rujukan lama.
