export const authCopy = {
  eyebrow: "Akun INTERNSYNC",
  title: "Masuk",
  intro:
    "Pakai email dan kata sandi untuk masuk instan, atau kirim tautan sekali klik ke emailmu.",
  emailLabel: "Email",
  emailPlaceholder: "nama@email.com",
  passwordLabel: "Kata sandi",
  passwordPlaceholder: "Minimal 8 karakter",
  confirmPasswordLabel: "Ulangi kata sandi",
  confirmPasswordPlaceholder: "Ketik ulang kata sandimu",
  submit: "Kirim tautan masuk",
  submitting: "Mengirim…",
  signInSubmit: "Masuk ke akun",
  signingIn: "Memeriksa…",
  signUpSubmit: "Buat akun gratis",
  signingUp: "Mendaftarkan…",
  resetRequestSubmit: "Kirim tautan atur ulang",
  resetUpdateSubmit: "Simpan kata sandi baru",
  updatingPassword: "Menyimpan…",
  sentTitle: "Cek emailmu",
  sentBody: "Tautan masuk sudah dikirim. Buka tautannya di perangkat ini.",
  signUpVerifyTitle: "Cek email untuk verifikasi",
  signUpVerifyBody:
    "Kami mengirim tautan konfirmasi ke emailmu. Klik tautannya untuk mengaktifkan akun.",
  resetSentTitle: "Tautan atur ulang terkirim",
  resetSentBody:
    "Buka tautan di emailmu untuk menyetel kata sandi baru. Berlaku terbatas.",
  resend: "Kirim ulang",
  resendIn: (seconds: number) => `Kirim ulang dalam ${seconds} detik`,
  changeEmail: "Ganti email",
  forgotPassword: "Lupa kata sandi?",
  backToSignIn: "Kembali ke masuk",
  errors: {
    emailRequired: "Isi emailmu dulu.",
    emailInvalid: "Format email belum benar.",
    passwordRequired: "Isi kata sandimu dulu.",
    passwordMin: "Kata sandi minimal 8 karakter.",
    passwordMismatch: "Konfirmasi kata sandi belum sama.",
    invalidCredentials: "Email atau kata sandi belum cocok. Coba periksa lagi.",
    emailNotConfirmed:
      "Email belum diverifikasi. Cek kotak masukmu atau pakai tab Tautan email.",
    alreadyRegistered:
      "Email ini sudah terdaftar. Langsung masuk atau atur ulang kata sandi.",
    rateLimited:
      "Terlalu banyak percobaan pengiriman email. Tunggu sebentar lalu coba lagi.",
    sendFailed: "Tautan belum bisa dikirim. Coba lagi sebentar.",
    signUpFailed: "Pendaftaran belum berhasil. Coba lagi sebentar.",
    resetFailed: "Kata sandi belum bisa diperbarui. Minta tautan baru.",
    linkInvalid:
      "Tautan masuk tidak berlaku atau sudah kedaluwarsa. Minta tautan baru.",
  },
} as const;
