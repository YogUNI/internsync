import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  actionText,
  criterionLabel,
  eligibilityCopy,
  explain,
  overallText,
  reasonText,
  viaText,
} from "./eligibility";

describe("eligibility copy", () => {
  it("stays in sync with copy/eligibility.json", () => {
    const root = resolve(process.cwd(), "../../copy/eligibility.json");
    const source = JSON.parse(readFileSync(root, "utf-8")) as unknown;
    expect(eligibilityCopy).toEqual(source);
  });

  it("formats reasons with profile and requirement", () => {
    expect(
      reasonText("semester_ok", { profile: "6", requirement: "minimal semester 5" }),
    ).toBe("Kamu semester 6, syaratnya minimal semester 5.");
    expect(reasonText("gpa_low")).toBe("IPK kamu —, syaratnya —.");
    expect(reasonText("tidak_ada")).toBe("");
  });

  it("labels overall, action, via and criteria", () => {
    expect(overallText("belum_layak")).toContain("belum terpenuhi");
    expect(actionText("make_portfolio")).toBe("Susun portofolio dari karya terbaikmu.");
    expect(actionText(null)).toBeNull();
    expect(viaText("embedding")).toBe("Mirip makna");
    expect(criterionLabel("min_gpa")).toBe("IPK minimum");
    expect(criterionLabel("document:portofolio")).toBe("Portofolio");
    expect(criterionLabel("document:motivation_letter")).toBe("Surat motivasi");
  });

  it("explains a criterion result", () => {
    expect(
      explain({
        criterion: "document:portofolio",
        reason_code: "doc_missing",
        action_code: "make_portfolio",
      }),
    ).toEqual({
      criterion: "Portofolio",
      reason: "Dokumen ini belum kamu tandai sebagai milikmu.",
      action: "Susun portofolio dari karya terbaikmu.",
    });
  });
});