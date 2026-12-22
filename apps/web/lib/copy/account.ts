export const accountCopy = {
  eyebrow: "Akun",
  title: "Akun dan privasi",
  intro: (email: string) => `Masuk sebagai ${email}.`,
  profile: {
    heading: "Profil",
    hint: "Dipakai untuk memeriksa kelayakan dan menyusun peta persiapanmu. Profil tidak pernah dikirim ke penyedia AI.",
    programLabel: "Program studi",
    semesterLabel: "Semester",
    semesterEmpty: "Belum tahu",
    skillsLabel: "Keterampilan",
    skillsHint: "Pisahkan dengan koma. Maksimal 20.",
    documentsLabel: "Dokumen yang sudah kamu miliki",
    save: "Simpan profil",
    saving: "Menyimpan…",
    saved: "Profil tersimpan.",
  },
  consents: {
    heading: "Persetujuan",
    hint: "Setiap tujuan punya izin sendiri dan bisa kamu cabut kapan saja.",
    items: {
      reminders: {
        label: "Pengingat tenggat",
        description: "Kirim pengingat H-7, H-3, dan H-1 untuk lamaran aktif.",
      },
      store_posting_text: {
        label: "Simpan teks lowongan",
        description:
          "Simpan teks lowongan yang kamu tempel agar bisa dibuka lagi. Tanpa izin ini, hanya hasil ekstraksi yang disimpan.",
      },
      store_practice_transcript: {
        label: "Simpan transkrip latihan",
        description:
          "Simpan transkrip jawaban latihan. Suara tidak pernah disimpan, dan mati secara bawaan.",
      },
    },
  },
  dataFlow: {
    heading: "Data yang dikirim ke AI",
    intro: "Hanya teks yang kamu berikan yang dikirim ke penyedia AI:",
    items: [
      "Teks lowongan yang kamu tempel.",
      "Teks jawabanmu, hanya bila kamu memulai latihan.",
    ],
    never: "Profil, email, dan riwayat lamaranmu tidak pernah dikirim ke AI.",
  },
  danger: {
    heading: "Ekspor dan hapus",
    export: "Ekspor data saya",
    delete: "Hapus akun",
    exporting: "Menyiapkan ekspor…",
    exported: "Ekspor diunduh ke perangkatmu.",
    hint: "Ekspor berisi semua data akunmu dalam satu berkas JSON. Menghapus akun menghapus semuanya.",
    deleteWord: "HAPUS",
    deleteTitle: "Hapus akun dan semua datanya?",
    deleteBody:
      "Profil, lowongan, papan, tugas, pengingat, dan catatan persetujuanmu ikut terhapus dan tidak bisa dikembalikan.",
    deletePrompt: "Ketik HAPUS untuk melanjutkan.",
    deleteInputLabel: "Konfirmasi hapus akun",
    deleteConfirm: "Hapus akun",
    deleteCancel: "Batal",
    deleting: "Menghapus…",
    deleted: "Akunmu sudah dihapus.",
  },
  errors: {
    semester: "Semester harus angka 1–14.",
    profile: "Profil belum tersimpan. Coba lagi.",
    consent: "Persetujuan belum tersimpan. Coba lagi.",
  },
};