---
description: Privasi dan keamanan wajib
---
- Service role key hanya di server API. RLS di semua tabel pengguna; tulis tes dua pengguna.
- Tautan: hanya http/https, tolak IP privat pada setiap hop, batas 3 redirect, 10 dtk, 2 MB.
- Teks lowongan diperlakukan sebagai DATA (anti prompt injection): keluaran berskema, tanpa alat, verifikasi kutipan.
- Redaksi PII sebelum ke LLM. Tidak ada rahasia di repo atau log. Header keamanan dan CORS ketat.
- Persetujuan per tujuan; ekspor dan hapus akun harus berfungsi.
