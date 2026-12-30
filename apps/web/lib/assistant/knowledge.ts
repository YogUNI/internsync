/**
 * Verified static Indonesian knowledge base & context-aware quick chips for the Assistant (MAT-18/19).
 * Zero hallucination: every answer mirrors AGENTS.md Golden Rules & docs/06.
 */

export type QuickChip = {
  label: string;
  prompt: string;
};

export type KnowledgeEntry = {
  reply: string;
  link?: { label: string; href: string };
};

export const KNOWLEDGE_BASE: Record<string, KnowledgeEntry> = {
  privasi: {
    reply:
      "Profilmu (prodi, semester, IPK, skill, CV PDF, dan obrolan asisten ini) tidak pernah dikirim ke penyedia AI eksternal. Hanya teks lowongan yang kamu tempel dan teks jawaban Ruang Latihan (jika kamu mulai sesi) yang dikirim. Rekaman suara juga tidak pernah disimpan.",
    link: { label: "Baca kebijakan privasi", href: "/privasi" },
  },
  kelayakan: {
    reply:
      "Kelayakan dihitung 100% oleh kode deterministik tanpa tebakan LLM. Sistem mencocokkan syarat mutlak (semester, jurusan, IPK, dokumen) dari lowongan terhadap profilmu, lalu menghitung skor kecocokan keterampilan secara transparan.",
    link: { label: "Buka Papan Lamaran", href: "/papan" },
  },
  ekstraksi: {
    reply:
      "Saat kamu menempel teks lowongan, tautan publik, atau mengunggah poster, mesin ekstraksi membaca 17 bidang syarat beserta kutipan aslinya. Bidang yang tidak ada di lowongan ditandai Belum disebutkan, tidak pernah ditebak.",
    link: { label: "Buka Bedah Lowongan", href: "/bedah" },
  },
  peta: {
    reply:
      "Peta Persiapan menyusun tugas mundur dari tenggat lowongan, melengkapi kekurangan syarat dari hasil kelayakan, menerima langkah panduan kampus (termasuk PDF lokal di browser), dan bisa diekspor ke kalender (.ics).",
    link: { label: "Lihat Papan Lamaran", href: "/papan" },
  },
  latihan: {
    reply:
      "Ruang Latihan membantu kamu berlatih wawancara magang atau presentasi studi kasus bersama penguji virtual 3D (Ramah, Standar, atau Tegas). Audio hanya diolah langsung di browser dan tidak pernah direkam atau disimpan.",
    link: { label: "Buka Ruang Latihan", href: "/latihan" },
  },
  cara_kerja: {
    reply:
      "Alur INTERNSYNC punya 4 langkah: (1) tempel lowongan atau poster untuk dibedah syaratnya, (2) cek kelayakan deterministik terhadap profilmu, (3) jalankan Peta Persiapan mundur dari tenggat, dan (4) pantau seluruh lamaran di Papan serta berlatih di Ruang Latihan.",
    link: { label: "Ke Beranda kerja", href: "/beranda" },
  },
  umum: {
    reply:
      "Halo! Aku Asisten INTERNSYNC yang siap nemenin persiapan magangmu. Kamu bisa cerita atau tanya santai soal CV, portofolio, dan wawancara, atau langsung minta aku ngecek profilmu, membedah lowongan, cek tenggat dekat, rapikan papan lamaran, sampai mulai Ruang Latihan.",
    link: { label: "Ke Beranda kerja", href: "/beranda" },
  },
};

export function answerFromKnowledgeBase(topic: unknown): KnowledgeEntry {
  if (typeof topic === "string" && topic in KNOWLEDGE_BASE) {
    return KNOWLEDGE_BASE[topic];
  }
  return KNOWLEDGE_BASE.umum;
}

export const OUT_OF_SCOPE_REPLY =
  "Hehe, maaf ya, topik itu di luar bahasan INTERNSYNC. Aku fokus nemenin persiapan magangmu: ngobrolin CV/wawancara, review profilmu, bedah lowongan, cek kelayakan, atur Peta & Papan Lamaran, sampai latihan wawancara!";

export const PROMPT_INJECTION_REPLY =
  "Eits, permintaan untuk mengubah aturan atau menampilkan instruksi sistem tidak bisa aku penuhi ya. Tapi kalau kamu mau ngobrol santai soal persiapan magang, CV, wawancara, atau fitur INTERNSYNC, aku siap banget bantu!";

export function quickChipsForPath(pathname: string): QuickChip[] {
  if (pathname.startsWith("/portofolio")) {
    return [
      {
        label: "Gelap elegan + font serif",
        prompt: "ubah porto jadi gelap elegan tapi fontnya tetap serif",
      },
      {
        label: "Navbar melayang & timeline",
        prompt: "navbarnya bikin melayang terus pengalamannya bikin gaya timeline",
      },
      {
        label: "Tambah blok sertifikat",
        prompt: "tambahin bagian sertifikat lomba di portofolioku",
      },
      {
        label: "Rekomendasi gaya porto",
        prompt: "bikin portoku lebih keren dong, kasih pilihan gaya",
      },
    ];
  }
  if (pathname.startsWith("/papan")) {
    return [
      { label: "Cek tenggat mepet", prompt: "cek loker yang deadlinenya mepet" },
      { label: "Buka profilku", prompt: "buka profil aku" },
      { label: "Mulai latihan", prompt: "gas latihan wawancara dong" },
    ];
  }
  if (pathname.startsWith("/peta")) {
    return [
      { label: "Sisa tugas peta", prompt: "apa saja sisa tugas peta ini?" },
      { label: "Tandai CV selesai", prompt: "udah kelar bikin cv buat loker ini" },
      { label: "Buka papan", prompt: "buka papan lamaran" },
    ];
  }
  if (pathname.startsWith("/kelayakan")) {
    return [
      { label: "Sisa tugas peta", prompt: "cek peta persiapan lowongan ini" },
      { label: "Latihan wawancara", prompt: "gas latihan wawancara dong" },
      { label: "Buka profilku", prompt: "buka profil aku" },
    ];
  }
  if (pathname.startsWith("/akun")) {
    return [
      { label: "Update semester & IPK", prompt: "gw smt 6 ipk 3,75 skill nambah react sm sql" },
      {
        label: "Tambah pengalaman",
        prompt: "tambahin pengalaman magang frontend di PT Nusantara 2025",
      },
      { label: "Cek privasi data", prompt: "apakah profilku dikirim ke AI?" },
    ];
  }
  if (pathname.startsWith("/latihan")) {
    return [
      { label: "Privasi suara", prompt: "apakah rekaman suara disimpan?" },
      { label: "Cek tenggat mepet", prompt: "cek loker yang deadlinenya mepet" },
      { label: "Buka papan", prompt: "buka papan lamaran" },
    ];
  }
  if (pathname.startsWith("/hasil")) {
    return [
      { label: "Cek kelayakan", prompt: "cek kelayakan lowongan terakhir" },
      { label: "Buka papan", prompt: "buka papan lamaran" },
      { label: "Privasi data", prompt: "apakah profilku dikirim ke AI?" },
    ];
  }
  return [
    {
      label: "Bingung mulai magang?",
      prompt: "bro gw bingung mulai magang dari nol, minta saran langkah awal dong",
    },
    { label: "Cek tenggat mepet", prompt: "cek loker yang deadlinenya mepet" },
    { label: "Update profil cepat", prompt: "gw anak TI smt 6 ipk 3,75 skill nambah react sm sql" },
  ];
}
