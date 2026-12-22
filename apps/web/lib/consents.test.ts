import { describe, expect, it } from "vitest";

import { latestConsents, sourceTextPayload } from "./consents";

describe("latestConsents", () => {
  it("defaults every purpose to false", () => {
    expect(latestConsents([])).toEqual({
      reminders: false,
      store_posting_text: false,
      store_practice_transcript: false,
    });
  });

  it("takes the newest row per purpose", () => {
    expect(
      latestConsents([
        { purpose: "reminders", granted: false, created_at: "2026-01-02" },
        { purpose: "reminders", granted: true, created_at: "2026-01-01" },
        { purpose: "store_posting_text", granted: true, created_at: "2026-01-01" },
      ]),
    ).toEqual({
      reminders: false,
      store_posting_text: true,
      store_practice_transcript: false,
    });
  });

  it("ignores unknown purposes", () => {
    expect(
      latestConsents([{ purpose: "other", granted: true, created_at: "2026-01-01" }])
        .reminders,
    ).toBe(false);
  });
});

describe("sourceTextPayload", () => {
  it("sends the raw text only when consent is on", () => {
    expect(sourceTextPayload(true, "Lowongan panjang")).toBe("Lowongan panjang");
  });

  it("drops the text when consent is off or text is missing", () => {
    expect(sourceTextPayload(false, "Lowongan panjang")).toBeNull();
    expect(sourceTextPayload(true, undefined)).toBeNull();
    expect(sourceTextPayload(true, null)).toBeNull();
    expect(sourceTextPayload(true, "")).toBeNull();
  });
});
