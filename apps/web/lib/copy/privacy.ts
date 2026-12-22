/** Static privacy policy copy (docs/10 6.2). Bahasa Indonesia, sapaan "kamu". */

export const PRIVACY_VERSION = "v1";
export const PRIVACY_UPDATED = "22 Desember 2026";
export const PRIVACY_CONTACT_URL = "https://github.com/YogUNI/internsync/issues";

export type PrivacySection = {
  id: string;
  title: string;
  intro?: string;
  items: { term: string; detail: string }[];
  note?: string;
};

export const privacyCopy = {
  eyebrow: "Privasi",
  title: "Kebijakan privasi",
  intro:
    "INTERNSYNC membantu kamu menyiapkan lamaran magang. Halaman ini menjelaskan data apa yang kami simpan, untuk apa, siapa yang memprosesnya, berapa lama, dan apa hakmu. Setiap tujuan punya izin sendiri dan bisa kamu cabut kapan saja.",
  updated: `Berlaku sejak ${PRIVACY_UPDATED} · versi ${PRIVACY_VERSION}`,
  sections: [
    {
      id: "data",
      title: "Data yang kami simpan",
      intro:
        "Kami hanya menyimpan yang dibutuhkan untuk membaca lowongan, memeriksa kelayakan, dan menyusun rencana persiapanmu.",
      items: [
        {
          term: "Email akun",
          detail:
            "Dipakai untuk tautan masuk tanpa kata sandi dan untuk pengingat tenggat bila kamu menyalakannya.",
        },
        {
          term: "Profil akademik",
          detail:
            "Program studi, semester, IPK (bila kamu isi), keterampilan, dan dokumen yang kamu tandai sudah dimiliki. Dipakai menghitung kelayakan; profil tidak pernah dikirim ke penyedia AI.",
        },
        {
          term: "Hasil baca lowongan",
          detail:
            "Syarat yang terbaca beserta kutipan buktinya, tenggat, dan dokumen yang diminta. Teks lowongan mentah hanya disimpan bila izin “Simpan teks lowongan” menyala.",
        },
        {
          term: "Papan dan rencana",
          detail:
            "Status lamaran, tugas persiapan, tanggal, dan pengingat yang kamu atur sendiri.",
        },
        {
          term: "Persetujuan",
          detail:
            `Catatan izin per tujuan beserta versi kebijakan (${PRIVACY_VERSION}) agar kamu bisa memeriksa dan mencabutnya kapan saja.`,
        },
        {
          term: "Latihan interview",
          detail:
            "Metrik cara bicara (tempo, kata pengisi, jeda) dan ringkasan. Transkrip jawaban hanya disimpan bila izin “Simpan transkrip latihan” menyala; rekaman suara tidak pernah disimpan.",
        },
      ],
    },
    {
      id: "tujuan",
      title: "Untuk apa data dipakai",
      items: [
        {
          term: "Membaca lowongan",
          detail:
            "Teks lowongan yang kamu tempel dikirim ke penyedia AI untuk diubah menjadi daftar syarat dengan kutipan bukti.",
        },
        {
          term: "Memeriksa kelayakan",
          detail:
            "Keputusan layak atau belum dihitung kode deterministik di server kami, bukan oleh AI, memakai profil dan syarat lowonganmu.",
        },
        {
          term: "Menyusun peta persiapan",
          detail:
            "Syarat yang belum terpenuhi menjadi tugas persiapan dengan tenggat, termasuk langkah dari panduan kampus bila kamu menempelkannya.",
        },
        {
          term: "Mengingatkan dan melatih",
          detail:
            "Pengingat H-7, H-3, dan H-1 hanya dikirim bila izin pengingat aktif. Ruang Latihan memakai jawabanmu hanya bila kamu memulai latihan.",
        },
      ],
    },
    {
      id: "tidak-disimpan",
      title: "Yang tidak kami simpan",
      items: [
        { term: "Rekaman suara", detail: "Tidak pernah disimpan, termasuk di Ruang Latihan." },
        {
          term: "Teks lowongan mentah tanpa izin",
          detail:
            "Tanpa izin “Simpan teks lowongan”, hanya hasil bacaannya yang tersimpan.",
        },
        {
          term: "Transkrip latihan tanpa izin",
          detail: "Izin ini mati secara bawaan dan hanya menyala bila kamu menyalakannya.",
        },
        {
          term: "Poster lowongan",
          detail: "Berkas poster yang diunggah dihapus paling lambat 1 jam setelah diproses.",
        },
        {
          term: "Hasil baca mode tamu",
          detail:
            "Hanya ada di tab browser kamu, bukan di server, dan kedaluwarsa 60 menit.",
        },
      ],
    },
    {
      id: "pihak-ketiga",
      title: "Siapa yang memproses",
      intro:
        "Kami memakai layanan pihak ketiga seperlunya. Profil, email, dan riwayat lamaranmu tidak pernah dikirim ke penyedia AI.",
      items: [
        {
          term: "Supabase",
          detail:
            "Autentikasi, basis data, dan penyimpanan poster. Data berada di region terdekat (Singapura).",
        },
        {
          term: "Penyedia AI",
          detail:
            "Menerima hanya teks lowongan yang kamu tempel atau teks jawaban latihan yang kamu mulai — tanpa profil, email, atau riwayat lamaran.",
        },
        {
          term: "Penyedia email",
          detail:
            "Menerima alamat emailmu dan isi pengingat tenggat, hanya bila izin pengingat aktif.",
        },
        {
          term: "Hosting web dan API",
          detail: "Menjalankan aplikasi dan menyimpan log teknis tanpa data pribadi.",
        },
      ],
    },
    {
      id: "retensi",
      title: "Berapa lama disimpan",
      items: [
        {
          term: "Data akun",
          detail:
            "Tersimpan selama akunmu ada. Menghapus akun menghapus profil, lowongan, kelayakan, papan, tugas, pengingat, dan catatan persetujuanmu.",
        },
        {
          term: "Teks lowongan mentah",
          detail:
            "Selama izin aktif. Mencabut izin menghentikan penyimpanan untuk lowongan berikutnya.",
        },
        {
          term: "Poster",
          detail: "Paling lama 1 jam setelah diproses.",
        },
        {
          term: "Log teknis dan biaya AI",
          detail:
            "Tanpa data pribadi; disimpan 90 hari lalu diringkas.",
        },
        {
          term: "Cadangan",
          detail:
            "Cadangan harian bawaan penyedia basis data; prosedur pemulihan diuji sebelum rilis publik.",
        },
      ],
    },
    {
      id: "hak",
      title: "Hakmu",
      intro:
        "Sesuai UU 27/2022 tentang Pelindungan Data Pribadi, kamu berhak atas data pribadimu.",
      items: [
        {
          term: "Melihat dan menyalin",
          detail:
            "Ekspor seluruh data akunmu sebagai satu berkas JSON.",
        },
        {
          term: "Memperbaiki",
          detail: "Ubah profil dan koreksi hasil baca lowongan langsung dari aplikasi.",
        },
        {
          term: "Menghapus",
          detail:
            "Hapus akun beserta seluruh datanya dari halaman Akun; konfirmasi dua langkah mencegah kecelakaan.",
        },
        {
          term: "Mencabut izin",
          detail:
            "Matikan pengingat tenggat, penyimpanan teks lowongan, atau transkrip latihan kapan saja di halaman Akun.",
        },
      ],
      note:
        "Ekspor data sudah bisa dilakukan dari tombol “Ekspor data saya” di halaman Akun; tombol hapus akun menyusul dan sementara itu permintaan hapus bisa dikirim lewat kontak di bawah.",
    },
  ] satisfies PrivacySection[],
  contact: {
    title: "Kontak",
    body:
      "Pertanyaan, keberatan, atau permintaan terkait data pribadimu bisa dikirim ke tim INTERNSYNC melalui isu di repositori publik proyek.",
    linkLabel: "Buka halaman isu",
    linkHref: PRIVACY_CONTACT_URL,
    extra:
      "Jangan pernah menulis kata sandi atau kode masuk di isu publik; kami tidak akan pernah memintanya.",
  },
} as const;