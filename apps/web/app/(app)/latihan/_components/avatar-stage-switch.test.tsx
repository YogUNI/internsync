// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const detectWebGlSpy = vi.fn(() => false);

vi.mock("@/lib/practice/webgl-guard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/practice/webgl-guard")>();
  return {
    ...actual,
    detectWebGlSupport: () => detectWebGlSpy(),
  };
});

import { AvatarStageSwitch } from "./avatar-stage-switch";

afterEach(() => {
  cleanup();
  detectWebGlSpy.mockReset();
  detectWebGlSpy.mockReturnValue(false);
});

const baseProps = {
  phase: "waiting_for_user" as const,
  scenario: "wawancara" as const,
  style: "standar" as const,
  personaName: "Pewawancara HR",
  scenarioLabel: "Wawancara magang",
  styleLabel: "Standar",
  currentQuestion: "Ceritakan proyek terbaikmu selama kuliah.",
  streamingText: "",
  interimTranscript: "",
  turnCount: 0,
  micLevel: 0,
  thinkingSlow: false,
  reaction: null,
};

describe("AvatarStageSwitch (Batch E2.1 — 3D VRM dynamic isolation & 2D fallback)", () => {
  it("falls back cleanly to AvatarStage2D when WebGL is unavailable even in 3d mode", () => {
    detectWebGlSpy.mockReturnValue(false);
    render(<AvatarStageSwitch {...baseProps} mode="3d" />);
    expect(screen.getByLabelText("Panggung penguji virtual")).toBeTruthy();
    expect(screen.getByTestId("practice-caption").textContent).toContain(
      "Ceritakan proyek terbaikmu",
    );
  });

  it("renders AvatarStage2D directly when user selects 2d power-saving mode", () => {
    detectWebGlSpy.mockReturnValue(true);
    render(<AvatarStageSwitch {...baseProps} mode="2d" />);
    expect(screen.getByLabelText("Panggung penguji virtual")).toBeTruthy();
    expect(detectWebGlSpy).not.toHaveBeenCalled();
  });
});
