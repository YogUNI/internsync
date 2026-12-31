import { describe, expect, it } from "vitest";

import {
  allowedMoves,
  BOARD_COLUMNS,
  canMove,
  nextStage,
  statusLabel,
  withdrawActionLabel,
  type ApplicationStatus,
} from "./status";

describe("application status rules (flexible student-friendly flow)", () => {
  it("allows moving forward or backward across active stages (saved..interview)", () => {
    expect(canMove("saved", "preparing")).toBe(true);
    expect(canMove("saved", "applied")).toBe(true);
    expect(canMove("saved", "result")).toBe(true);
    expect(canMove("ready", "saved")).toBe(true);
    expect(canMove("interview", "applied")).toBe(true);
    expect(canMove("preparing", "preparing")).toBe(false);
  });

  it("allows archiving/withdrawing from any active stage before result", () => {
    for (const from of ["saved", "preparing", "ready", "applied", "interview"]) {
      expect(canMove(from as ApplicationStatus, "withdrawn")).toBe(true);
    }
  });

  it("allows misclick recovery from result -> interview only, and restore from withdrawn -> saved only", () => {
    expect(canMove("result", "interview")).toBe(true);
    expect(canMove("result", "withdrawn")).toBe(false);
    expect(canMove("result", "saved")).toBe(false);

    expect(canMove("withdrawn", "saved")).toBe(true);
    expect(canMove("withdrawn", "applied")).toBe(false);
    expect(canMove("withdrawn", "result")).toBe(false);
  });

  it("computes allowedMoves, nextStage, and context-aware withdrawActionLabel", () => {
    expect(allowedMoves("saved")).toEqual([
      "preparing",
      "ready",
      "applied",
      "interview",
      "result",
      "withdrawn",
    ]);
    expect(allowedMoves("result")).toEqual(["interview"]);
    expect(allowedMoves("withdrawn")).toEqual(["saved"]);

    expect(nextStage("saved")).toBe("preparing");
    expect(nextStage("interview")).toBe("result");
    expect(nextStage("result")).toBeNull();
    expect(nextStage("withdrawn")).toBe("saved");

    expect(withdrawActionLabel("saved")).toBe("Arsipkan / batalkan");
    expect(withdrawActionLabel("ready")).toBe("Arsipkan / batalkan");
    expect(withdrawActionLabel("applied")).toBe("Tarik lamaran");
    expect(withdrawActionLabel("interview")).toBe("Tarik lamaran");
  });

  it("labels all statuses in Indonesian and keeps 6 active columns", () => {
    expect(BOARD_COLUMNS).toHaveLength(6);
    expect(statusLabel("saved")).toBe("Tersimpan");
    expect(statusLabel("preparing")).toBe("Persiapan");
    expect(statusLabel("ready")).toBe("Siap");
    expect(statusLabel("applied")).toBe("Dilamar");
    expect(statusLabel("interview")).toBe("Wawancara");
    expect(statusLabel("result")).toBe("Hasil");
    expect(statusLabel("withdrawn")).toBe("Diarsipkan");
    expect(statusLabel("lain")).toBe("lain");
  });
});
