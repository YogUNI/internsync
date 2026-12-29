// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiProblem } from "@/lib/api/problem";

import { PracticeRoomClient } from "./practice-room-client";

const mockCreateSession = vi.fn();
const mockStreamTurn = vi.fn();
const mockFinishSession = vi.fn();
const mockSetConsent = vi.fn();

vi.mock("@/lib/auth/use-access-token", () => ({
  useAccessToken: () => ({ token: "test-jwt", ready: true }),
}));

vi.mock("@/lib/hooks/use-consents", () => ({
  useConsents: () => ({
    consents: {
      reminders: false,
      store_posting_text: false,
      store_practice_transcript: false,
    },
    loading: false,
    setConsent: mockSetConsent,
  }),
}));

vi.mock("@/lib/api/practice", () => ({
  createPracticeSession: (...args: unknown[]) => mockCreateSession(...args),
  streamPracticeTurn: (...args: unknown[]) => mockStreamTurn(...args),
  finishPracticeSession: (...args: unknown[]) => mockFinishSession(...args),
}));

describe("PracticeRoomClient S6 -> S7 -> S8 (docs/10 8.3)", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders S6 setup with DataFlowNote, scenarios, styles, posting picker, and walks to S8 summary", async () => {
    mockCreateSession.mockResolvedValue({
      session_id: "sess-1",
      scenario: "wawancara",
      style: "tegas",
      persona: { name: "Pewawancara HR", voice: "id-ID" },
      first_question: "Ceritakan proyek magang paling relevan yang pernah kamu kerjakan.",
      store_transcript: false,
    });

    mockStreamTurn
      .mockImplementationOnce(
        async (
          _sid: string,
          _body: unknown,
          _tok: string,
          handlers?: { onToken?: (text: string) => void },
        ) => {
          handlers?.onToken?.("Apa hasil ");
          handlers?.onToken?.("terukur dari proyek itu?");
          return {
            question: "Apa hasil terukur dari proyek itu?",
            turn: 1,
            finished: false,
          };
        },
      )
      .mockImplementationOnce(async () => ({
        question: "Terima kasih, sesi selesai.",
        turn: 3,
        finished: true,
      }));

    mockFinishSession.mockResolvedValue({
      session_id: "sess-1",
      summary: {
        tempo: { avg_wpm: 132, status: "ideal" },
        fillers: { total: 2, per_minute: 3.5 },
        pauses: { total: 2, avg_per_turn: 1 },
        duration_total_s: 45,
        turns_answered: 2,
        structure: {
          scenario: "wawancara",
          score: 3,
          of: 4,
          parts: [
            { name: "situasi", present: 1, note: "Konteks HMJ jelas." },
            { name: "tugas", present: 1, note: "Peran koordinator disebutkan." },
            { name: "aksi", present: 1, note: "Menjelaskan kalender konten." },
            { name: "hasil", present: 0, note: "Tambahkan angka capaian." },
          ],
          notes: "3/4",
        },
        advice: "Tambahkan satu angka dampak terukur pada bagian akhir jawabanmu.",
      },
    });

    render(
      <PracticeRoomClient
        postings={[{ id: "post-1", title: "PR Intern", company: "PT Aksara Media" }]}
      />,
    );

    // S6 assertions
    expect(screen.getByRole("heading", { name: "Ruang Latihan" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Wawancara magang/i })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Presentasi & studi kasus magang/i }),
    ).toBeTruthy();
    expect(screen.queryByText(/Sidang tugas akhir/i)).toBeNull();
    expect(screen.getByText(/Data yang dikirim ke AI/i)).toBeTruthy();
    expect(screen.getByText(/mati \(bawaan\)/i)).toBeTruthy();
    expect(screen.getByLabelText(/Sesuaikan dengan lowongan tersimpan/i)).toBeTruthy();

    // Switch style to Tegas & pick posting
    fireEvent.click(screen.getByRole("button", { name: "Tegas" }));
    fireEvent.change(screen.getByLabelText(/Sesuaikan dengan lowongan tersimpan/i), {
      target: { value: "post-1" },
    });

    // Start session -> transitions to S7
    fireEvent.click(screen.getByRole("button", { name: /Mulai latihan sekarang/i }));

    await waitFor(() => {
      expect(screen.getByTestId("practice-caption").textContent).toContain(
        "Ceritakan proyek magang paling relevan yang pernah kamu kerjakan.",
      );
    });
    expect(mockCreateSession).toHaveBeenCalledWith(
      {
        scenario: "wawancara",
        style: "tegas",
        posting_id: "post-1",
        store_transcript: false,
      },
      "test-jwt",
    );

    // Submit turn 1 via typing mode
    const textarea = screen.getByLabelText(/Mode ketik/i);
    fireEvent.change(textarea, {
      target: { value: "Saya membuat kalender editorial untuk akun HMJ selama satu semester." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Kirim jawaban/i }));

    await waitFor(() => {
      expect(screen.getByTestId("practice-caption").textContent).toContain(
        "Apa hasil terukur dari proyek itu?",
      );
    });

    // Mobile bottom sheet transcript opens & closes cleanly
    fireEvent.click(screen.getByRole("button", { name: /Transkrip \(3\)/i }));
    expect(screen.getByRole("dialog", { name: /Transkrip sesi latihan/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tutup transkrip" }));
    expect(screen.queryByRole("dialog", { name: /Transkrip sesi latihan/i })).toBeNull();

    // Submit final turn -> triggers finishPracticeSession -> S8 summary
    fireEvent.change(screen.getByLabelText(/Mode ketik/i), {
      target: { value: "Jangkauan konten naik 30 persen dalam dua bulan." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Kirim jawaban/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Struktur jawaban: 3 dari 4 bagian terpenuhi/i }),
      ).toBeTruthy();
    });
    expect(screen.getByTestId("practice-advice").textContent).toContain("angka dampak terukur");
    expect(screen.getByText(/132 kpm/i)).toBeTruthy();

    // Restart returns to S6
    fireEvent.click(screen.getByRole("button", { name: /Latihan lagi/i }));
    expect(screen.getByRole("button", { name: /Mulai latihan sekarang/i })).toBeTruthy();
  });

  it("surfaces friendly alert when daily session limit (429) is hit", async () => {
    mockCreateSession.mockRejectedValue(
      new ApiProblem({
        status: 429,
        code: "rate_limited",
        detail: "Batas 10 sesi latihan per hari tercapai.",
      }),
    );

    render(<PracticeRoomClient />);
    fireEvent.click(screen.getByRole("button", { name: /Mulai latihan sekarang/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/Terlalu banyak permintaan/i);
    });
  });

  it("renders past session history, inline consent toggle, and MetricBar in summary", async () => {
    render(
      <PracticeRoomClient
        history={[
          {
            id: "hist-1",
            scenario: "presentasi",
            style: "ramah",
            startedAt: "2026-12-26T08:00:00Z",
            summary: {
              tempo: { avg_wpm: 145, status: "ideal" },
              fillers: { total: 1, per_minute: 2.0 },
              pauses: { total: 1, avg_per_turn: 0.5 },
              duration_total_s: 30,
              turns_answered: 2,
              structure: {
                scenario: "presentasi",
                score: 3,
                of: 3,
                parts: [
                  { name: "pesan", present: 1, note: "Pesan utama jelas." },
                  { name: "bukti", present: 1, note: "Menyebut data survei." },
                  { name: "ajakan", present: 1, note: "Ajakan jelas." },
                ],
              },
              advice: "Pertahankan struktur ringkas ini.",
            },
          },
        ]}
      />,
    );

    // Inline consent switch toggles store_practice_transcript
    fireEvent.click(screen.getByRole("switch", { name: "Simpan transkrip latihan" }));
    expect(mockSetConsent).toHaveBeenCalledWith("store_practice_transcript", true);

    // Past history item opens summary with MetricBar, date/style subtitle, and back/restart
    expect(screen.getByTestId("practice-history")).toBeTruthy();
    expect(screen.getByText("26 Des 2026")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Lihat rangkuman" }));
    expect(
      screen.getByRole("heading", { name: /Struktur jawaban: 3 dari 3 bagian terpenuhi/i }),
    ).toBeTruthy();
    expect(screen.getByTestId("metric-bar")).toBeTruthy();
    expect(screen.getByText(/Gaya Ramah · 26 Des 2026/)).toBeTruthy();

    // Clicking "Latihan lagi" returns to S6 with that history session's scenario & style preselected
    fireEvent.click(screen.getByRole("button", { name: /Latihan lagi/i }));
    expect(screen.getByRole("button", { name: "Ramah" })).toHaveAttribute("aria-pressed", "true");
  });

  it("pre-selects wawancara and linked posting when initialPostingId is provided (MAT-11)", () => {
    render(
      <PracticeRoomClient
        postings={[
          { id: "post-1", title: "Frontend Intern", company: "PT Alpha" },
          { id: "post-2", title: "Data Intern", company: "PT Beta" },
        ]}
        initialPostingId="post-2"
      />,
    );

    const select = screen.getByLabelText(
      /Sesuaikan dengan lowongan tersimpan/i,
    ) as HTMLSelectElement;
    expect(select.value).toBe("post-2");
    expect(screen.getByTestId("practice-posting-banner").textContent).toContain(
      "Data Intern (PT Beta)",
    );
  });

  it("shows non-judgmental adaptive reaction cue and lets the user toggle Reaksi karakter off (MAT-14)", async () => {
    mockCreateSession.mockResolvedValue({
      session_id: "sess-react",
      scenario: "wawancara",
      style: "standar",
      persona: { name: "Pewawancara HR", voice: "id-ID" },
      first_question: "Ceritakan proyek kampus yang pernah kamu kerjakan.",
      store_transcript: false,
    });
    mockStreamTurn.mockResolvedValue({
      question: "Apa hasil konkret dari kegiatan itu?",
      turn: 1,
      finished: false,
    });

    render(<PracticeRoomClient />);

    // Reaksi karakter switch defaults to ON in S6
    const setupSwitch = screen.getByRole("switch", { name: "Reaksi karakter" });
    expect(setupSwitch).toHaveAttribute("aria-checked", "true");

    fireEvent.click(screen.getByRole("button", { name: /Mulai latihan sekarang/i }));
    await waitFor(() => {
      expect(screen.getByTestId("practice-caption")).toBeInTheDocument();
    });

    // Answer >= 12 words without concrete result -> triggers missing_outcome cue
    fireEvent.change(screen.getByLabelText(/Mode ketik/i), {
      target: {
        value:
          "Semester lalu saya membantu panitia acara fakultas mengurus jadwal rapat koordinasi dan materi publikasi harian.",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Kirim jawaban/i }));

    await waitFor(() => {
      expect(screen.getByTestId("practice-reaction-cue")).toHaveTextContent(
        /hasil nyata/i,
      );
    });

    // Toggling Reaksi karakter OFF in S7 immediately hides the cue
    const activeSwitch = screen.getByRole("switch", { name: "Reaksi karakter" });
    expect(activeSwitch).toHaveAttribute("aria-checked", "true");
    fireEvent.click(activeSwitch);
    expect(activeSwitch).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByTestId("practice-reaction-cue")).toBeNull();
  });

  it("renders S7 voice controls (0,9x/1,0x/1,15x, replay, mute) when speechSynthesis is available (MAT-14B)", async () => {
    const spokenRates: number[] = [];
    class FakeUtterance {
      text: string;
      lang = "";
      rate = 1;
      voice: SpeechSynthesisVoice | null = null;
      onboundary: ((ev: { charIndex: number; charLength?: number }) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    const speakSpy = vi.fn((u: FakeUtterance) => {
      spokenRates.push(u.rate);
    });
    const cancelSpy = vi.fn();

    (window as unknown as { SpeechSynthesisUtterance: unknown })
      .SpeechSynthesisUtterance = FakeUtterance;
    (window as unknown as { speechSynthesis: unknown }).speechSynthesis = {
      speak: speakSpy,
      cancel: cancelSpy,
      getVoices: () => [
        { name: "Google Bahasa Indonesia", lang: "id-ID", localService: false },
      ],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };

    try {
      mockCreateSession.mockResolvedValue({
        session_id: "sess-voice",
        scenario: "wawancara",
        style: "standar",
        persona: { name: "Pewawancara HR", voice: "id-ID" },
        first_question: "Ceritakan proyek kampus paling berkesan.",
        store_transcript: false,
      });

      render(<PracticeRoomClient />);
      fireEvent.click(screen.getByRole("button", { name: /Mulai latihan sekarang/i }));

      await waitFor(() => {
        expect(screen.getByTestId("practice-voice-controls")).toBeInTheDocument();
      });

      expect(speakSpy).toHaveBeenCalledTimes(1);
      expect(spokenRates[0]).toBe(1.0);

      // Change speed to 1,15x -> restarts speech at 1.15 rate
      const fastBtn = screen.getByRole("button", { name: "1,15×" });
      fireEvent.click(fastBtn);
      expect(fastBtn).toHaveAttribute("aria-pressed", "true");
      expect(speakSpy).toHaveBeenCalledTimes(2);
      expect(spokenRates[1]).toBe(1.15);

      // Mute button toggles pressed state & cancels active speech
      const muteBtn = screen.getByRole("button", { name: /Bisukan suara penguji/i });
      fireEvent.click(muteBtn);
      expect(cancelSpy).toHaveBeenCalled();
      expect(
        screen.getByRole("button", { name: /Nyalakan suara penguji/i }),
      ).toHaveAttribute("aria-pressed", "true");

      // Replay unmutes and speaks current question again
      fireEvent.click(screen.getByRole("button", { name: /Putar ulang pertanyaan/i }));
      expect(speakSpy).toHaveBeenCalledTimes(3);
    } finally {
      delete (window as unknown as { speechSynthesis?: unknown }).speechSynthesis;
      delete (window as unknown as { SpeechSynthesisUtterance?: unknown })
        .SpeechSynthesisUtterance;
      window.localStorage.clear();
    }
  });

  it("supports S6 pre-flight badges, S7 0-turn finish confirmation, cheat-sheet, Ctrl+Enter, metrics pill, and S8 copy/trends (MAT-14C)", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    mockCreateSession.mockResolvedValue({
      session_id: "sess-e23",
      scenario: "wawancara",
      style: "standar",
      persona: { name: "Pewawancara HR", voice: "id-ID" },
      first_question: "Ceritakan proyek kampus yang paling kamu banggakan.",
      store_transcript: false,
    });
    mockStreamTurn.mockResolvedValue({
      question: "Terima kasih, sesi selesai.",
      turn: 1,
      finished: true,
    });
    mockFinishSession.mockResolvedValue({
      session_id: "sess-e23",
      summary: {
        tempo: { avg_wpm: 138, status: "ideal" },
        fillers: { total: 1, per_minute: 1.5 },
        pauses: { total: 0, avg_per_turn: 0 },
        duration_total_s: 36,
        turns_answered: 1,
        structure: {
          scenario: "wawancara",
          score: 4,
          of: 4,
          parts: [
            { name: "situasi", present: 1, note: "Jelas." },
            { name: "tugas", present: 1, note: "Jelas." },
            { name: "aksi", present: 1, note: "Jelas." },
            { name: "hasil", present: 1, note: "Naik 30%." },
          ],
        },
        advice: "Pertahankan alur STAR ini.",
      },
    });

    render(
      <PracticeRoomClient
        history={[
          {
            id: "prev-1",
            scenario: "wawancara",
            style: "standar",
            startedAt: "2026-12-27T08:00:00Z",
            summary: {
              tempo: { avg_wpm: 185, status: "cepat" },
              fillers: { total: 4, per_minute: 5.0 },
              pauses: { total: 2, avg_per_turn: 1.0 },
              duration_total_s: 40,
              turns_answered: 2,
              structure: { scenario: "wawancara", score: 3, of: 4, parts: [] },
              advice: "Pelankan sedikit tempo.",
            },
          },
        ]}
      />,
    );

    // S6 pre-flight audio readiness card
    expect(screen.getByTestId("preflight-audio-card")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Mulai latihan sekarang/i }));
    await waitFor(() => {
      expect(screen.getByTestId("practice-caption")).toBeInTheDocument();
    });

    // Clicking finish at 0 turns opens safety confirmation dialog instead of calling API
    fireEvent.click(screen.getByRole("button", { name: /Akhiri & lihat rangkuman/i }));
    expect(screen.getByTestId("confirm-finish-zero-dialog")).toBeInTheDocument();
    expect(mockFinishSession).not.toHaveBeenCalled();

    // Cancel keeps user in S7
    fireEvent.click(screen.getByRole("button", { name: /Lanjut menjawab/i }));
    expect(screen.queryByTestId("confirm-finish-zero-dialog")).toBeNull();

    // Toggle STAR cheat-sheet open & verify content
    fireEvent.click(screen.getByTestId("practice-cheatsheet-toggle"));
    expect(screen.getByTestId("practice-cheatsheet-panel")).toHaveTextContent(
      /Kerangka jawaban STAR/i,
    );

    // Auto-grow textarea has spellCheck=false and submits cleanly on Ctrl+Enter
    const textarea = screen.getByLabelText(/Mode ketik/i);
    expect(textarea).toHaveAttribute("spellcheck", "false");
    fireEvent.change(textarea, {
      target: {
        value:
          "Saya memimpin proyek web HMJ dan berhasil menaikkan pengunjung 30 persen.",
      },
    });
    fireEvent.keyDown(textarea, { key: "Enter", ctrlKey: true });

    // S8 renders trend comparison strip & copy button
    await waitFor(() => {
      expect(screen.getByTestId("practice-trend-strip")).toBeInTheDocument();
    });
    expect(screen.getByTestId("practice-trend-strip")).toHaveTextContent(
      /\+1 bagian struktur/i,
    );
    expect(screen.getByTestId("practice-trend-strip")).toHaveTextContent(
      /3 kata pengisi lebih sedikit/i,
    );

    fireEvent.click(screen.getByTestId("copy-summary-btn"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0]).toContain("Struktur jawaban: 4/4 bagian terpenuhi");
  });
});
