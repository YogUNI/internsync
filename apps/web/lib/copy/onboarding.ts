export const onboardingCopy = {
  eyebrow: "Profil",
  title: "Kenalan dulu, yuk",
  intro:
    "Tiga langkah singkat supaya saran persiapanmu pas. Kamu bisa lewati dan lengkapi nanti.",
  stepLabel: (step: number) => `Langkah ${step} dari 3`,
  steps: ["Studi", "Keterampilan", "Dokumen"],
  study: {
    heading: "Apa program studimu dan semester berapa sekarang?",
    programLabel: "Program studi",
    programPlaceholder: "Contoh: Ilmu Komunikasi",
    semesterLabel: "Semester",
    semesterEmpty: "Belum tahu",
  },
  skills: {
    heading: "Keterampilan yang kamu punya",
    hint: "Pilih dari saran atau tulis sendiri. Kosongkan kalau belum yakin.",
    inputLabel: "Tambah keterampilan",
    inputPlaceholder: "Contoh: fotografi",
    add: "Tambah",
    remove: (skill: string) => `Hapus ${skill}`,
  },
  documents: {
    heading: "Dokumen yang sudah kamu miliki",
    hint: "Centang yang sudah ada. Kami tidak mengunggah berkas apa pun.",
  },
  buttons: {
    next: "Lanjut",
    back: "Kembali",
    save: "Simpan profil",
    skip: "Lewati dulu",
    saving: "Menyimpan…",
  },
  errors: {
    semester: "Semester harus angka 1–14.",
    save: "Profil belum tersimpan. Coba lagi.",
  },
};