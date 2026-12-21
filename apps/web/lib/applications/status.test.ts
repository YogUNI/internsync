import { describe, expect, it } from "vitest";

import {
  allowedMoves,
  APPLICATION_STATUSES,
  canMove,
  statusLabel,
  type ApplicationStatus,
} from "./status";

const FLOW: ApplicationStatus[] = [
  "saved",
  "preparing",
  "ready",
  "applied",
  "interview",
  "result",
];

describe("application status rules", () => {
  it("moves forward one step at a time", () => {
    for (let index = 0; index < FLOW.length - 1; index += 1) {
      expect(canMove(FLOW[index], FLOW[index + 1])).toBe(true);
    }
  });

  it("never jumps over a step or moves backwards", () => {
    expect(canMove("saved", "applied")).toBe(false);
    expect(canMove("ready", "saved")).toBe(false);
    expect(canMove("interview", "applied")).toBe(false);
    expect(canMove("preparing", "preparing")).toBe(false);
  });

  it("allows withdrawing from any status before result", () => {
    for (const from of ["saved", "preparing", "ready", "applied", "interview"]) {
      expect(canMove(from as ApplicationStatus, "withdrawn")).toBe(true);
    }
  });

  it("keeps result and withdrawn final", () => {
    for (const to of APPLICATION_STATUSES) {
      expect(canMove("result", to)).toBe(false);
      expect(canMove("withdrawn", to)).toBe(false);
    }
  });

  it("lists allowed moves in order with withdrawn last", () => {
    expect(allowedMoves("saved")).toEqual(["preparing", "withdrawn"]);
    expect(allowedMoves("interview")).toEqual(["result", "withdrawn"]);
    expect(allowedMoves("result")).toEqual([]);
    expect(allowedMoves("withdrawn")).toEqual([]);
  });

  it("labels statuses in Indonesian", () => {
    expect(statusLabel("saved")).toBe("Tersimpan");
    expect(statusLabel("preparing")).toBe("Persiapan");
    expect(statusLabel("ready")).toBe("Siap");
    expect(statusLabel("applied")).toBe("Dilamar");
    expect(statusLabel("interview")).toBe("Wawancara");
    expect(statusLabel("result")).toBe("Hasil");
    expect(statusLabel("withdrawn")).toBe("Ditarik");
    expect(statusLabel("lain")).toBe("lain");
  });
});