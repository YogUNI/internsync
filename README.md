# INTERNSYNC — Agent Pack

Paket ini berisi semua yang dibutuhkan agen pengembang (Antigravity, Hermes) untuk memahami dan membangun INTERNSYNC, platform web pendamping kesiapan magang mahasiswa (proposal PKM-KI 2026, tim Universitas Mercu Buana).

## Cara memakai paket ini
1. Salin seluruh isi zip ke root repositori baru (`internsync/`). Pertahankan struktur foldernya.
2. Buka repositori di Antigravity atau Hermes. Keduanya membaca `AGENTS.md` di root sebagai konteks proyek.
3. Skills: Antigravity memakai folder `.agents/skills/` (workspace) dan `.agents/rules/`, `.agents/workflows/`. Hermes memakai skill berformat SKILL.md di `~/.hermes/skills/`; salin atau buat symlink dari `.agents/skills/*`. **Verifikasi jalur folder pada versi yang terpasang** sebelum mengandalkannya.
4. Mulai dari `docs/10-rencana-eksekusi.md`. Kerjakan fase berurutan. Satu langkah = satu cabang = satu PR kecil.
5. Bila menemukan hal yang ambigu: ikuti "Default" yang tertulis, catat pertanyaannya di `docs/11-pertanyaan-terbuka.md`, lalu lanjut. Jangan berhenti dan jangan mengarang.

## Urutan baca (untuk manusia dan agen)
| Urutan | Berkas | Isi |
|---|---|---|
| 1 | `docs/00-ringkasan-proyek.md` | Ide, masalah, solusi, ruang lingkup, keputusan terkunci, glosarium |
| 2 | `docs/01-fitur.md` | Semua fitur: alur, aturan, kasus tepi, kriteria penerimaan |
| 3 | `docs/02-arsitektur.md` | Arsitektur, tech stack beserta alasannya, struktur repo |
| 4 | `docs/03-engine-ai.md` | Engine AI: NLP, ML, deep learning, evaluasi, pelatihan |
| 5 | `docs/04-database-supabase.md` + `schema/001_init.sql` | Skema database, RLS, storage |
| 6 | `docs/05-api-kontrak.md` | Endpoint dan skema data |
| 7 | `docs/06-ui-ux-desain.md` + `design/` | Palet, token, layout, gaya visual, komponen, teks antarmuka |
| 8 | `docs/07-ruang-latihan.md` | Fitur latihan interview dengan karakter 3D (tahap bertahap) |
| 9 | `docs/08-keamanan-privasi.md`, `docs/09-pengujian-evaluasi.md` | Keamanan dan pengujian |
| 10 | `docs/10-rencana-eksekusi.md` | **Langkah demi langkah** yang harus dieksekusi |
| 11 | `docs/11-pertanyaan-terbuka.md` | Poin yang belum jelas, untuk dibrainstorm |
| 12 | `docs/12-proposal-pkm-ki.md` | Kaitan produk dengan proposal dan bukti KI |
| 13 | `docs/13-diagram.md` + `diagrams/*.mmd` | Semua diagram (Mermaid) |
| 14 | `docs/14-protokol-perubahan-dan-celah.md` | **Apa yang belum ada**, dan cara mengubah spesifikasi dengan aman |
| — | `prompts/kickoff-hermes.md` | Prompt pembuka untuk agen |

## Prompt pembuka
Salin isi `prompts/kickoff-hermes.md` sebagai pesan pertama ke agen.

## Diagram
Semua diagram berformat Mermaid, dapat dirender di GitHub, VS Code (ekstensi Mermaid), atau mermaid.live. Agen membaca teksnya langsung.

## Status dokumen
Versi 1.0, Desember 2026. Sumber kebenaran berurutan bila ada pertentangan: `00` dan `01` (apa) > `02` sampai `09` (bagaimana) > `13` (gambar) > `12` (narasi proposal). Perbaiki sumber yang benar lebih dulu, lalu diagram, baru kode.
