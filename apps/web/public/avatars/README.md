# Aset Avatar 3D VRM Ruang Latihan (`/latihan`)

Folder ini menyimpan berkas karakter 3D berformat **VRM (0.x atau 1.0)** untuk panggung *Studio PBR Interview Room* di halaman `/latihan`.

## Berkas Bawaan & Lisensi
- **`penguji.vrm`** (`12,52 MB`) — Model sampel resmi **Pixiv / VRoid Project (`AvatarSample_C`)**, berlisensi **CC0 1.0 Universal (Public Domain Dedication)**. Dicatat resmi pada `docs/adr/0015-karakter-3d-vrm-ruang-latihan.md`.

## Cara Mengganti dengan Karakter `.vrm` Realistis Kustom
Kamu bisa membuat karakter penguji semi-realistis (blazer kantor/kemeja HRD atau dosen) lewat **VRoid Studio** (gratis) atau **Blender → VRM**, lalu taruh langsung di folder ini **tanpa mengubah kode apa pun**:
- `penguji.vrm` — karakter utama (bawaan untuk semua situasi).
- `penguji-hrd.vrm` *(opsional)* — otomatis dipakai saat situasi **Wawancara magang** bila berkas ini ada.
- `penguji-dosen.vrm` *(opsional)* — otomatis dipakai saat situasi **Sidang tugas akhir** bila berkas ini ada.
- `penguji-pitch.vrm` *(opsional)* — otomatis dipakai saat situasi **Presentasi singkat** bila berkas ini ada.

## Syarat Teknis Berkas `.vrm`
1. Ukuran disarankan **≤ 10–15 MB** (kompres tekstur maks `1024×1024` agar cepat dimuat di laptop/HP mahasiswa).
2. Sertakan *blendshape* standar VRM: vokal (`aa/ih/ou/ee/oh` atau `a/i/u/e/o`), `blink`, `happy/joy`, `relaxed/fun`, dan `surprised`.
3. Pastikan hak cipta/lisensi bebas dipakai & tidak memakai kemiripan wajah tokoh nyata (`docs/07` §7).
