# ADR 0013 — Hapus dependensi tidak terpakai `sqlalchemy` dan `asyncpg` dari `apps/api`

- **Tanggal:** 2026-12-27
- **Status:** Diterima
- **Terkait:** `docs/11-pertanyaan-terbuka.md` (C9), `docs/15-audit-celah-dan-perbaikan.md` (`P2-09`)

## Konteks
Seluruh akses database di `apps/api` berjalan melalui klien HTTP PostgREST `SupabaseAdmin` (`apps/api/app/db.py`) dan RPC Postgres. Audit kode menyeluruh menunjukkan `0` import `sqlalchemy` maupun `asyncpg` di `apps/api/app/` dan `apps/api/tests/`.

## Keputusan
Menghapus `sqlalchemy` dan `asyncpg` dari `apps/api/pyproject.toml` (serta memperbarui `apps/api/uv.lock`).

## Konsekuensi
- Memperkecil permukaan kerentanan (`pip-audit`), ukuran image Docker `apps/api`, dan waktu build CI.
- Jika di masa depan API membutuhkan koneksi SQL langsung (misalnya transaksi kompleks di luar PostgREST/RPC), `psycopg` atau `asyncpg` dapat ditambahkan kembali melalui ADR baru.
