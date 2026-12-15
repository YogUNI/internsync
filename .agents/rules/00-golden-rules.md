---
description: Aturan emas INTERNSYNC yang selalu berlaku
---
1. Kelayakan = kode deterministik, bukan LLM. `eligibility` tidak boleh mengimpor modul LLM.
2. Nilai hasil AI selalu membawa kutipan yang ada di sumber; yang tidak ada = `tidak_disebutkan`.
3. Profil pengguna tidak pernah dikirim ke penyedia AI. Suara tidak disimpan secara bawaan.
4. Tidak ada scraping. Tidak ada unggahan CV/transkrip di MVP. Tidak ada peran admin atau pihak kampus.
5. Tidak ada klaim performa tanpa angka evaluasi. Tidak ada dependensi baru tanpa ADR.
6. Ambigu: pakai Default di docs, catat di `docs/11`, lanjut. Jangan mengarang.
