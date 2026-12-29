# ADR 0015 — Karakter 3D VRM Ruang Latihan (`three` + `@pixiv/three-vrm`) & Aset CC0

- **Tanggal:** 2026-12-29
- **Status:** Diterima
- **Terkait:** Aturan Emas #6 (`AGENTS.md`), `docs/07-ruang-latihan.md` §7, `docs/10-rencana-eksekusi.md` Fase 8.6, `docs/16-pematangan-engine-dan-produk.md` Batch E2

## Konteks
Tahap 2 Ruang Latihan (`docs/07` §1 & §7) memerlukan karakter penguji 3D berformat **VRM** di browser yang tampil semi-realistis pada panggung Deep Navy dengan pencahayaan studio PBR, gerak prosedural alami, sinkronisasi bibir, serta **fallback otomatis ke 2D** bila WebGL tidak tersedia atau FPS turun di bawah 20 fps selama 3 detik. Seluruh beban 3D tidak boleh memengaruhi halaman utama (`/` s.d. `/papan`).

## Keputusan
1. Menambahkan dependensi `three` (`^0.188.0`), `@pixiv/three-vrm` (`^3.7.0`), dan dev-dependency `@types/three` pada `apps/web`.
2. Memakai **`three` + `@pixiv/three-vrm` langsung di dalam komponen `<canvas>` terisolasi** (`avatar-stage-3d.tsx`) tanpa menambahkan `@react-three/fiber`, untuk menghindari konflik *peer dependency* / reconciler pada **React 19.3.1** dan memangkas ~120 KB overhead bundel tambahan, sambil memberi kendali penuh atas `RoomEnvironment` PBR IBL, `ACESFilmicToneMapping`, `webglcontextlost`, `ResizeObserver`, dan *FPS Watchdog*.
3. Memuat `AvatarStage3D` 100% melalui **`next/dynamic(..., { ssr: false })` khusus di rute `/latihan`** sehingga seluruh rute lain menerima **0 KB** kode Three.js.
4. Menyediakan berkas aset bawaan **`apps/web/public/avatars/penguji.vrm`** (`12,52 MB`, di bawah batas `15 MB`) dari model sampel resmi **VRoid Project / Pixiv `AvatarSample_C`** berlisensi **CC0 1.0 Universal (Public Domain Dedication — `allowedUserName: Everyone`, `commercialUssageName: Allow`)**, tidak menggunakan wajah tokoh nyata, lengkap dengan blendshape vokal (`a, i, u, e, o`), kedip (`blink`), dan ekspresi (`joy, fun, angry, sorrow`). Tersedia slot *drop-in* opsional tanpa ubah kode untuk aset `.vrm` kustom per skenario (`penguji-hrd.vrm`, `penguji-dosen.vrm`, `penguji-pitch.vrm`).
5. Menambahkan `blob:` pada direktif `connect-src` CSP (`apps/web/lib/security-headers.ts`) agar `GLTFLoader` / `ImageBitmapLoader` dapat mendekode tekstur tertanam di dalam berkas `.vrm` secara lokal tanpa CDN eksternal.

## Konsekuensi
- **Isolasi bundel & kinerja:** Rute non-latihan bebas Three.js; perangkat tanpa WebGL atau ber-FPS `< 20` selama 3 detik otomatis beralih mulus ke `AvatarStage2D` melalui `ErrorBoundary` + `webgl-guard.ts`.
- **Legalitas & privasi:** Lisensi CC0 1.0 bebas dipakai untuk PKM-KI dan produksi; seluruh render 3D berjalan 100% lokal di GPU/browser mahasiswa tanpa mengirim data apa pun ke pihak ketiga.
- **Ukuran repo:** 1 berkas `.vrm` (`12,52 MB`) berada di `apps/web/public/avatars/` agar langsung berjalan secara lokal dan di Vercel tanpa CDN eksternal.
