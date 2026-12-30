// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { RequirementsResult } from "@/lib/api/client";

import { HasilView } from "./hasil-view";

afterEach(cleanup);

const SAMPLE_TEXT = [
  "Dicari: PR Intern (Divisi Komunikasi Korporat)",
  "PT Contoh Media Nusantara, penempatan Jakarta (Hybrid)",
  "Kualifikasi:",
  "- Mahasiswa aktif jurusan Ilmu Komunikasi, minimal semester 5 ke atas.",
  "- IPK minimal 3,00 dari skala 4,00.",
  "- Terbiasa menulis rilis media, copywriting, dan memakai Canva.",
  "- Lampirkan CV dan portofolio tulisan.",
  "Batas akhir lamaran: 20 Januari 2027.",
].join("\n");

const SAMPLE_RESULT: RequirementsResult = {
  position: {
    value: "PR Intern",
    status: "ditemukan",
    confidence: 0.95,
    evidence: [{ quote: "PR Intern" }],
  },
  company: {
    value: "PT Contoh Media Nusantara",
    status: "ditemukan",
    confidence: 0.95,
    evidence: [{ quote: "PT Contoh Media Nusantara" }],
  },
  location: {
    value: "Jakarta",
    status: "ditemukan",
    confidence: 0.9,
    evidence: [{ quote: "Jakarta" }],
  },
  work_mode: {
    value: "hybrid",
    status: "ditemukan",
    confidence: 0.9,
    evidence: [{ quote: "Hybrid" }],
  },
  deadline: {
    value: "2027-01-20",
    status: "ditemukan",
    confidence: 0.9,
    evidence: [{ quote: "20 Januari 2027" }],
  },
  min_semester: {
    value: 5,
    status: "ditemukan",
    confidence: 0.9,
    evidence: [{ quote: "minimal semester 5 ke atas" }],
  },
  accepted_majors: {
    value: ["Ilmu Komunikasi"],
    status: "ditemukan",
    confidence: 0.9,
    evidence: [{ quote: "Ilmu Komunikasi" }],
  },
  min_gpa: {
    value: 3,
    status: "ditemukan",
    confidence: 0.9,
    evidence: [{ quote: "IPK minimal 3,00" }],
  },
  required_documents: {
    value: ["cv", "portofolio"],
    status: "ditemukan",
    confidence: 0.9,
    evidence: [{ quote: "CV dan portofolio tulisan" }],
  },
  required_skills: {
    value: ["rilis media", "copywriting", "Canva"],
    status: "ambigu",
    confidence: 0.6,
    evidence: [{ quote: "rilis media, copywriting, dan memakai Canva" }],
  },
};

describe("HasilView (S2 Lembar Bedah)", () => {
  it("renders grouped 17 fields, coverage summary, Indonesian formats, and special missing/ambiguous states", () => {
    render(
      <HasilView
        result={SAMPLE_RESULT}
        sourceText={SAMPLE_TEXT}
        pipelineVersion="0.1.0"
        latencyMs={420}
        signedIn
        signInHref="/masuk?next=%2Fhasil%2F1"
        onConfirm={vi.fn(async () => {})}
        confirming={false}
        confirmed={false}
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "PR Intern" })).toBeInTheDocument();
    expect(screen.getAllByTestId("field-card")).toHaveLength(17);

    // Group headings
    expect(screen.getByText("Ringkasan posisi")).toBeInTheDocument();
    expect(screen.getByText("Syarat kelayakan & dokumen")).toBeInTheDocument();
    expect(screen.getByText("Benefit & kontak")).toBeInTheDocument();

    // Indonesian formatting: date, comma GPA, documents as readable labels
    expect(screen.getAllByText("20 Jan 2027").length).toBeGreaterThan(0);
    expect(screen.getByText("3,00")).toBeInTheDocument();
    expect(screen.getByText("Minimal semester 5")).toBeInTheDocument();
    expect(screen.getByText("Portofolio")).toBeInTheDocument();

    // Coverage readout: 9 found, 1 ambiguous, 7 missing
    expect(screen.getByTestId("hasil-coverage")).toHaveTextContent("9 / 17");

    // Ambiguous helper note (docs/06 §11)
    expect(
      screen.getByText(
        "Kami kurang yakin soal bagian ini. Cek dan perbaiki bila perlu.",
      ),
    ).toBeInTheDocument();

    // Missing field special dashed state (docs/06 §7 S2)
    const missingCards = screen
      .getAllByTestId("field-card")
      .filter((el) => el.getAttribute("data-status") === "tidak_disebutkan");
    expect(missingCards).toHaveLength(7);
    expect(missingCards[0].className).toContain("border-dashed");
    expect(
      within(missingCards[0]).getByText(
        "Tidak ada di lowongan. Isi sendiri bila kamu tahu.",
      ),
    ).toBeInTheDocument();
  });

  it("filters cards by status cleanly", () => {
    render(
      <HasilView
        result={SAMPLE_RESULT}
        sourceText={SAMPLE_TEXT}
        pipelineVersion="0.1.0"
        signedIn
        signInHref="/masuk"
        onConfirm={vi.fn(async () => {})}
        confirming={false}
        confirmed={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /^Perlu dicek/ }));
    expect(screen.getAllByTestId("field-card")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: /^Belum disebutkan/ }));
    expect(screen.getAllByTestId("field-card")).toHaveLength(7);

    fireEvent.click(screen.getByRole("button", { name: /^Ditemukan/ }));
    expect(screen.getAllByTestId("field-card")).toHaveLength(9);

    fireEvent.click(screen.getByRole("button", { name: /^Semua/ }));
    expect(screen.getAllByTestId("field-card")).toHaveLength(17);
  });

  it("links card quotes and highlight navigation bidirectionally with EvidenceText", () => {
    render(
      <HasilView
        result={SAMPLE_RESULT}
        sourceText={SAMPLE_TEXT}
        pipelineVersion="0.1.0"
        signedIn
        signInHref="/masuk"
        onConfirm={vi.fn(async () => {})}
        confirming={false}
        confirmed={false}
      />,
    );

    const quoteBtn = screen.getByRole("button", { name: /IPK minimal 3,00/ });
    fireEvent.click(quoteBtn);

    const activeMark = document.querySelector(
      'mark[data-highlight-id="min_gpa"][data-active="true"]',
    );
    expect(activeMark).not.toBeNull();

    // Navigate to next highlight via stepper button
    const nextBtn = screen.getByRole("button", { name: "Kutipan berikutnya" });
    fireEvent.click(nextBtn);
    const anyActive = document.querySelector('mark[data-active="true"]');
    expect(anyActive).not.toBeNull();
    expect(anyActive?.getAttribute("data-highlight-id")).not.toBe("min_gpa");
  });

  it("supports inline edit, per-field undo, and submits exact corrections on confirm", () => {
    const onConfirm = vi.fn(async () => {});
    render(
      <HasilView
        result={SAMPLE_RESULT}
        sourceText={SAMPLE_TEXT}
        pipelineVersion="0.1.0"
        signedIn
        signInHref="/masuk"
        onConfirm={onConfirm}
        confirming={false}
        confirmed={false}
      />,
    );

    // Edit GPA from 3 to 3.25
    fireEvent.click(screen.getByRole("button", { name: "Ubah IPK minimum" }));
    const input = screen.getByLabelText("Nilai baru untuk IPK minimum");
    fireEvent.change(input, { target: { value: "3.25" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));

    const gpaCard = document.querySelector(
      '[data-field="min_gpa"]',
    ) as HTMLElement;
    expect(within(gpaCard).getByText("3,25")).toBeInTheDocument();
    expect(screen.getByText("1 koreksi siap disimpan.")).toBeInTheDocument();

    // Confirm sends exact Correction payload + effective job_type + opt-in default false
    fireEvent.click(screen.getByRole("button", { name: "Konfirmasi hasil" }));
    expect(onConfirm).toHaveBeenCalledWith(
      [{ field: "min_gpa", new_value: 3.25 }],
      "tidak_jelas",
      false,
    );

    // Per-field undo restores original value
    fireEvent.click(
      screen.getByRole("button", { name: "Urungkan ubahan IPK minimum" }),
    );
    expect(within(gpaCard).getByText("3,00")).toBeInTheDocument();
  });

  it("shows sign-in CTA for guests and board link when already confirmed", () => {
    const { rerender } = render(
      <HasilView
        result={SAMPLE_RESULT}
        sourceText={SAMPLE_TEXT}
        pipelineVersion="0.1.0"
        signedIn={false}
        signInHref="/masuk?next=%2Fhasil%2Ftamu"
        onConfirm={vi.fn(async () => {})}
        confirming={false}
        confirmed={false}
      />,
    );

    const signInLink = screen.getByRole("link", { name: "Masuk untuk menyimpan" });
    expect(signInLink).toHaveAttribute("href", "/masuk?next=%2Fhasil%2Ftamu");

    rerender(
      <HasilView
        result={SAMPLE_RESULT}
        sourceText={SAMPLE_TEXT}
        pipelineVersion="0.1.0"
        signedIn
        signInHref="/masuk"
        onConfirm={vi.fn(async () => {})}
        confirming={false}
        confirmed
      />,
    );

    expect(
      screen.getByRole("link", { name: "Lihat papan lamaran" }),
    ).toHaveAttribute("href", "/papan");
  });

  it("shows dismissible celebration banner when justExtracted is true", async () => {
    render(
      <HasilView
        result={SAMPLE_RESULT}
        sourceText={SAMPLE_TEXT}
        pipelineVersion="0.1.0"
        signedIn
        signInHref="/masuk"
        onConfirm={vi.fn(async () => {})}
        confirming={false}
        confirmed={false}
        justExtracted
      />,
    );

    const banner = screen.getByTestId("hasil-success-banner");
    expect(banner).toHaveTextContent("Lowongan berhasil dibedah!");
    fireEvent.click(
      screen.getByRole("button", { name: "Tutup pemberitahuan berhasil" }),
    );
    await waitFor(() => {
      expect(screen.queryByTestId("hasil-success-banner")).toBeNull();
    });
  });

  it("renders local poster preview for image sourceMode and never falls back to a fake text label", () => {
    const { rerender } = render(
      <HasilView
        result={SAMPLE_RESULT}
        sourceMode="image"
        posterDataUrl="data:image/png;base64,iVBORw0KGgo="
        posterName="magang-pr.png"
        pipelineVersion="r1+ner:none+llm:vision"
        signedIn
        signInHref="/masuk"
        onConfirm={vi.fn(async () => {})}
        confirming={false}
        confirmed={false}
      />,
    );

    expect(screen.getByText("Poster lowongan")).toBeInTheDocument();
    expect(screen.getByText("magang-pr.png")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Pratinjau poster magang-pr.png" }),
    ).toHaveAttribute("src", "data:image/png;base64,iVBORw0KGgo=");

    rerender(
      <HasilView
        result={SAMPLE_RESULT}
        sourceMode="image"
        pipelineVersion="r1+ner:none+llm:vision"
        signedIn
        signInHref="/masuk"
        onConfirm={vi.fn(async () => {})}
        confirming={false}
        confirmed={false}
      />,
    );
    expect(
      screen.getByText("Gambar poster tidak disimpan di server"),
    ).toBeInTheDocument();
  });

  it("renders URL source header badge and direct eligibility shortcut when confirmed with postingId", () => {
    render(
      <HasilView
        result={SAMPLE_RESULT}
        sourceText={SAMPLE_TEXT}
        sourceMode="url"
        sourceUrl="https://careers.example.id/intern/pr"
        postingId="33333333-3333-3333-3333-333333333333"
        pipelineVersion="0.2.0"
        signedIn
        signInHref="/masuk"
        onConfirm={vi.fn(async () => {})}
        confirming={false}
        confirmed
      />,
    );

    expect(screen.getByText("Teks dari tautan publik")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "careers.example.id" }),
    ).toHaveAttribute("href", "https://careers.example.id/intern/pr");
    expect(
      screen.getByRole("link", { name: "Lanjut cek kelayakan" }),
    ).toHaveAttribute(
      "href",
      "/kelayakan/33333333-3333-3333-3333-333333333333",
    );
  });

  it("renders opt-in community share checkbox unchecked by default and forwards true when checked", () => {
    const onConfirm = vi.fn(async () => {});
    render(
      <HasilView
        result={SAMPLE_RESULT}
        sourceText={SAMPLE_TEXT}
        pipelineVersion="0.3.0"
        signedIn
        signInHref="/masuk"
        onConfirm={onConfirm}
        confirming={false}
        confirmed={false}
      />,
    );

    const checkbox = screen.getByTestId("share-community-checkbox");
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: "Konfirmasi hasil" }));
    expect(onConfirm).toHaveBeenCalledWith([], "tidak_jelas", true);
  });
});
