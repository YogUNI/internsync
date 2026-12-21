# 0010 — `@dnd-kit/core` untuk papan lamaran

- Tanggal: 2026-12-21
- Status: diputuskan
- Konteks: `docs/10` 5.5 meminta papan lamaran dengan kartu yang bisa diseret dan
  **juga** bisa dipindah lewat menu untuk pengguna keyboard dan layar sentuh. Drag
  and drop dengan pointer events buatan sendiri sulit dibuat dapat diakses; HTML5
  drag-and-drop tidak bekerja di perangkat sentuh.
- Opsi:
  - A. **`@dnd-kit/core` + `@dnd-kit/utilities`**. Ringan (~40 kB), tanpa DOM
    virtual, punya sensor pointer/keyboard sendiri (tapi menu "Pindahkan ke…" tetap
    kita buat karena lebih jelas bagi pembaca layar), dan mendukung React 19.
  - B. HTML5 drag-and-drop bawaan. Tanpa dependensi, tetapi tidak jalan di iOS/Android
    dan tidak bisa dioperasikan keyboard.
  - C. `react-beautiful-dnd` / `@hello-pangea/dnd`. Lebih besar, terikat pada
    struktur DOM tertentu, dan rekomendasi perawatannya berubah-ubah.
- Keputusan: **Opsi A**.
- Alasan: memenuhi syarat aksesibilitas "seret **dan** menu" tanpa menulis
  pengelolaan koordinat dan sensor sendiri. `@dnd-kit/utilities` hanya untuk helper
  `CSS.Translate.toString`.
- Konsekuensi: dua paket baru di `apps/web/package.json`; `KanbanBoard` menerima
  `onMove(id, to, from)` dan menolak perpindahan yang tidak sah lewat `canMove`
  sebelum memanggil Supabase. Kartu tetap punya tombol "Pindahkan ke…" yang bekerja
  tanpa sensor dnd-kit.