# Panduan Produk & Cara Kerja INTERNSYNC

## Gambaran Umum INTERNSYNC
<!-- tags: internsync, fitur, cara kerja, apa itu, mahasiswa -->
INTERNSYNC adalah asisten persiapan magang khusus mahasiswa Indonesia. Alur kerjanya terdiri dari lima tahap utama: melengkapi profil mahasiswa di `/akun` atau `/mulai`, membedah syarat lowongan di `/beranda` (teks, tautan publik, atau poster), mengecek kelayakan deterministik di `/kelayakan`, menyusun peta persiapan mundur di `/peta`, dan memantau lamaran di `/papan`. Hanya mahasiswa yang menjadi pengguna; tidak ada pihak kampus atau fakultas di dalam sistem.

## Cara Membedah Lowongan (Teks, Tautan, dan Poster)
<!-- tags: ekstraksi, bedah, lowongan, tautan, poster, lembar bedah, kutipan -->
Kamu bisa menempel teks lowongan langsung, memasukkan tautan publik lowongan, atau mengunggah poster gambar (PNG, JPG, WEBP) dari `/beranda` atau halaman awal. Mesin ekstraksi membaca 17 bidang syarat lalu menampilkan hasilnya di Lembar Bedah (`/hasil`) berdampingan dengan teks sumber dan kutipan bukti asli. Kamu selalu bisa mengoreksi bidang yang keliru sebelum menekan Konfirmasi hasil.

## Status Tidak Disebutkan dan Anti Halusinasi
<!-- tags: tidak_disebutkan, halusinasi, kutipan, bukti, akurasi, ambigu -->
Sesuai Aturan Emas #2 INTERNSYNC, setiap bidang yang tidak tertulis di lowongan selalu diberi status `tidak_disebutkan` dan tidak pernah ditebak. Setiap bidang berstatus `ditemukan` atau `ambigu` wajib membawa kutipan bukti langsung dari teks atau poster sumber. Bila verifikasi kutipan gagal, sistem otomatis menurunkan bidang tersebut ke `tidak_disebutkan` agar mahasiswa tidak tertipu informasi karangan.

## Mesin Kelayakan Deterministik (Bukan LLM)
<!-- tags: kelayakan, rumus, deterministik, syarat mutlak, skor keterampilan, llm -->
Keputusan kelayakan di INTERNSYNC dihitung 100% oleh kode deterministik, bukan oleh LLM (Aturan Emas #1). Mesin membandingkan profilmu (program studi, semester, tingkat akhir, IPK, keterampilan, dan dokumen) terhadap syarat lowongan yang sudah kamu konfirmasi. Setiap syarat mutlak diperiksa secara transparan dengan alasan yang jelas, sedangkan kecocokan keterampilan dihitung terpisah dari keterampilan wajib, nilai tambah, dan bidang.

## Arti Tiga Status Kelayakan (Layak, Perlu Dicek, Belum Layak)
<!-- tags: layak, perlu_dicek, belum_layak, memenuhi, belum memenuhi, status kelayakan, arti status -->
Di halaman `/kelayakan`, hasil evaluasi ditampilkan dalam tiga status resmi: **Memenuhi**, **Perlu dicek**, dan **Belum memenuhi**. Status **Memenuhi** berarti seluruh syarat mutlak yang tertulis di lowongan sudah sesuai dengan profilmu. Status **Perlu dicek** muncul ketika ada syarat yang belum disebutkan jelas di lowongan, ada data profilmu yang masih kosong, atau dokumen tertentu perlu dilengkapi sebelum mendaftar. Status **Belum memenuhi** berarti ada syarat mutlak (misalnya minimal IPK, minimal semester, atau jurusan tertentu) yang saat ini belum sesuai dengan profilmu, lengkap dengan daftar kekurangan spesifiknya.

## Peta Persiapan Mundur dan Ekspor Kalender (.ics)
<!-- tags: peta persiapan, jadwal mundur, tenggat, kalender, ics, tugas -->
Di halaman `/peta`, INTERNSYNC menyusun daftar tugas persiapan secara mundur dari tenggat pendaftaran lowongan, menggabungkan templat jalur magang (Mandiri, KP/PKL, MSIB, BUMN) dengan kekurangan hasil cek kelayakanmu. Kamu bisa menandai tugas selesai, mengatur ulang tanggal, lalu menekan tombol Tambahkan ke Kalender (.ics) agar tenggat dan jadwal persiapan langsung masuk ke Google Calendar atau Apple Calendar di HP dan laptopmu.

## Mengunggah PDF Panduan Magang Kampus Secara Lokal
<!-- tags: panduan kampus, pdf, buku panduan, kp, tugas panduan, lokal -->
Jika prodi atau kampusmu punya buku panduan KP atau magang dalam format PDF, kamu bisa menjatuhkannya langsung di dialog panduan kampus pada halaman `/peta`. File PDF dibaca 100% lokal di browser memakai `pdfjs-dist` tanpa mengunggah file PDF mentah ke server. Setelah teksnya terbaca, kamu bisa meninjau langkah administrasi kampus lalu memilih langkah yang ingin dijadikan tugas di peta persiapanmu.

## Papan Lamaran, Aturan Satu Langkah, dan Mode Bandingkan
<!-- tags: papan, kanban, status lamaran, bandingkan, compare, ditarik, hapus -->
Papan Lamaran (`/papan`) memantau seluruh lamaranmu dalam tujuh tahap: Tersimpan, Persiapan, Siap dilamar, Dilamar, Wawancara, Hasil, dan Ditarik. Perpindahan status dibatasi maju satu langkah berurutan (kecuali Ditarik) agar riwayat progresmu tetap rapi. Kamu juga bisa menyimpan catatan pribadi per lamaran, menghapus lamaran yang tidak jadi diikuti, atau memakai Mode Bandingkan untuk menjejerkan 2 sampai 3 lowongan berdampingan secara objektif.

## Ruang Latihan Wawancara dan Reaksi Adaptif
<!-- tags: ruang latihan, latihan, wawancara, presentasi, studi kasus, star, tempo, audio -->
Ruang Latihan (`/latihan`) membantumu berlatih menjawab pertanyaan wawancara magang (HR & user) maupun presentasi studi kasus magang dengan pilihan gaya penguji Ramah, Standar, atau Tegas serta karakter 3D VRM. Kamu bisa membuka latihan langsung dengan konteks lowongan tertentu lewat tombol Latihan wawancara di `/kelayakan` atau `/peta`. Pengenalan suara berjalan di browser untuk transkrip sementara, rekaman suara tidak pernah disimpan (Aturan Emas #7), dan di akhir sesi kamu mendapat rangkuman tempo bicara, jeda, serta rubrik STAR.

## Isi Otomatis Profil dari CV PDF Secara Lokal
<!-- tags: cv pdf, isi otomatis, profil, onboarding, mulai, pengalaman -->
Saat melengkapi profil di `/mulai` atau `/akun`, kamu bisa mengunggah CV dalam format PDF untuk mengisi jurusan, semester, IPK, daftar keahlian, dan riwayat pengalaman/proyek secara otomatis. Proses pembacaan CV PDF berjalan 100% lokal di browsermu sehingga file CV dan data pribadimu tidak pernah dikirim ke penyedia AI eksternal. Kamu tetap memegang kendali penuh untuk memeriksa dan menyunting hasilnya sebelum menyimpan.

## Privasi Data dan Aturan Emas INTERNSYNC
<!-- tags: privasi, aman, dikirim ke ai, data pribadi, aturan emas, keamanan -->
INTERNSYNC dirancang ketat mengikuti tujuh Aturan Emas privasi. Tabel profilmu (nama, email, jurusan, IPK, skill, CV) tidak pernah dikirim ke penyedia AI eksternal (Aturan Emas #3). Hanya teks lowongan yang kamu tempel (serta teks jawaban latihan atau pertanyaan konsultasi yang sudah disaring PII-nya atas pilihanmu) yang diproses AI. Tidak ada scraping otomatis, rekaman suara tidak disimpan, dan penyimpanan teks lowongan atau transkrip latihan hanya aktif jika kamu menyalakan izinnya di `/akun`.

## Ekspor Data dan Hapus Akun Kapan Saja
<!-- tags: ekspor data, hapus akun, akun, unduh data, kontrol data -->
Di halaman `/akun`, kamu memiliki kendali penuh atas seluruh datamu. Kamu dapat mengekspor seluruh arsip profil, lowongan tersimpan, lamaran, dan riwayat latihan dalam satu file JSON kapan saja. Jika ingin berhenti memakai INTERNSYNC, tersedia fitur hapus akun permanen dengan konfirmasi ketik HAPUS yang menghapus seluruh data pribadimu dari basis data secara tuntas.
