export const DOCUMENT_OPTIONS = [
  { value: "cv", label: "CV" },
  { value: "portofolio", label: "Portofolio" },
  { value: "transkrip", label: "Transkrip nilai" },
  { value: "surat_pengantar", label: "Surat pengantar" },
  { value: "surat_rekomendasi", label: "Surat rekomendasi" },
  { value: "motivation_letter", label: "Motivation letter" },
  { value: "ktm", label: "KTM" },
  { value: "sertifikat", label: "Sertifikat" },
] as const;

export type DocumentValue = (typeof DOCUMENT_OPTIONS)[number]["value"];