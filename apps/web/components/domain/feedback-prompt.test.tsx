// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FeedbackPrompt } from "./feedback-prompt";

const mockSubmitFeedback = vi.fn();

vi.mock("@/lib/api/client", () => ({
  submitFeedback: (...args: unknown[]) => mockSubmitFeedback(...args),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("FeedbackPrompt", () => {
  it("submits helpfulness vote and optional note, then shows confirmation", async () => {
    mockSubmitFeedback.mockResolvedValue({ id: "fb-1", saved: true });

    render(
      <FeedbackPrompt
        targetType="extraction"
        targetId="22222222-3333-4444-5555-666666666666"
        token="jwt-token"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Ya, membantu/i }));
    fireEvent.change(screen.getByLabelText(/Catatan tambahan/i), {
      target: { value: "Kutipan buktinya jelas." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Kirim masukan/i }));

    await waitFor(() => {
      expect(screen.getByTestId("feedback-saved")).toBeInTheDocument();
    });
    expect(mockSubmitFeedback).toHaveBeenCalledWith(
      {
        target_type: "extraction",
        target_id: "22222222-3333-4444-5555-666666666666",
        helpful: true,
        note: "Kutipan buktinya jelas.",
      },
      "jwt-token",
    );
  });
});
