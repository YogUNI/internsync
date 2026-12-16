export const authCopy = {
  eyebrow: "Akun",
  title: "Masuk",
  intro: "Kami kirim tautan ke emailmu. Tanpa kata sandi.",
  emailLabel: "Email",
  emailPlaceholder: "nama@email.com",
  submit: "Kirim tautan masuk",
  submitting: "Mengirim…",
  sentTitle: "Cek emailmu",
  sentBody: "Tautan masuk sudah dikirim. Buka tautannya di perangkat ini.",
  resend: "Kirim ulang",
  resendIn: (seconds: number) => `Kirim ulang dalam ${seconds} detik`,
  changeEmail: "Ganti email",
  errors: {
    emailRequired: "Isi emailmu dulu.",
    emailInvalid: "Format email belum benar.",
    sendFailed: "Tautan belum bisa dikirim. Coba lagi sebentar.",
    linkInvalid:
      "Tautan masuk tidak berlaku atau sudah kedaluwarsa. Minta tautan baru.",
  },
} as const;