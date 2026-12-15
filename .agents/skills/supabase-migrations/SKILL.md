---
name: supabase-migrations
description: Mengubah skema database Supabase dengan aman (migrasi, RLS, tipe TypeScript). Gunakan setiap kali menambah atau mengubah tabel.
---
# Migrasi Supabase
Sumber: `docs/04`, `schema/001_init.sql`. Satu perubahan = satu migrasi baru (`supabase migration new <nama>`); jangan edit migrasi yang sudah di-push. Setiap tabel pengguna: `user_id`, RLS aktif, policy `user_id = (select auth.uid())`. Tabel hasil engine hanya ditulis service role. Setelah migrasi: `supabase db reset`, `supabase gen types typescript --local`, tambah/ubah tes RLS dua pengguna.
