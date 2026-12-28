import { describe, expect, it } from "vitest";

import type { BoardCard } from "@/components/domain/application-card";

import {
  extractEligibilityCompareMeta,
  extractPostingCompareMeta,
  formatDeadlineSummary,
  formatDurationLabel,
  formatEligibilitySummary,
  formatProgressSummary,
  formatSkillScoreSummary,
  formatWorkModeLabel,
  toggleCompareSelection,
} from "./compare";

function makeCard(overrides: Partial<BoardCard> = {}): BoardCard {
  return {
    id: "app-1",
    postingId: "post-1",
    title: "Frontend Intern",
    company: "PT Contoh Digital",
    deadline: "2027-01-20",
    status: "preparing",
    done: 3,
    total: 5,
    ...overrides,
  };
}

describe("board compare helpers (MAT-21)", () => {
  it("extracts posting work_mode, duration_months, and location while ignoring tidak_disebutkan", () => {
    expect(
      extractPostingCompareMeta({
        work_mode: { value: "hybrid", status: "ditemukan" },
        duration_months: { value: 6, status: "ditemukan" },
        location: { value: "Jakarta Selatan", status: "ditemukan" },
      }),
    ).toEqual({
      workMode: "hybrid",
      durationMonths: 6,
      location: "Jakarta Selatan",
    });

    expect(
      extractPostingCompareMeta({
        work_mode: { value: "remote", status: "tidak_disebutkan" },
        duration_months: { value: null, status: "tidak_disebutkan" },
        location: { value: "", status: "tidak_disebutkan" },
      }),
    ).toEqual({
      workMode: null,
      durationMonths: null,
      location: null,
    });
  });

  it("extracts eligibility overall and treats empty skill_breakdown as neutral (no 0% score)", () => {
    expect(
      extractEligibilityCompareMeta({
        overall: "layak",
        skill_score: 0.82,
        skill_breakdown: [{ skill: "react", match: 1, weight: 1, via: "exact" }],
      }),
    ).toEqual({
      eligibilityOverall: "layak",
      skillScore: 0.82,
      hasSkillCriteria: true,
    });

    expect(
      extractEligibilityCompareMeta({
        overall: "layak",
        skill_score: 0,
        skill_breakdown: [],
      }),
    ).toEqual({
      eligibilityOverall: "layak",
      skillScore: null,
      hasSkillCriteria: false,
    });
  });

  it("enforces deterministic 3-item selection cap and unselection", () => {
    expect(toggleCompareSelection([], "a")).toEqual({
      next: ["a"],
      limitReached: false,
    });
    expect(toggleCompareSelection(["a", "b"], "a")).toEqual({
      next: ["b"],
      limitReached: false,
    });
    expect(toggleCompareSelection(["a", "b", "c"], "d")).toEqual({
      next: ["a", "b", "c"],
      limitReached: true,
    });
  });

  it("formats Indonesian work mode, duration, eligibility, skill score, deadline, and task progress", () => {
    expect(formatWorkModeLabel("remote")).toBe("Remote (WFH)");
    expect(formatWorkModeLabel("hybrid")).toBe("Hybrid");
    expect(formatWorkModeLabel("onsite")).toBe("Onsite (WFO)");
    expect(formatWorkModeLabel(null)).toBe("Tidak disebutkan");

    expect(formatDurationLabel(3)).toBe("3 bulan");
    expect(formatDurationLabel(3.5)).toBe("3,5 bulan");
    expect(formatDurationLabel(null)).toBe("Tidak disebutkan");

    expect(formatEligibilitySummary("layak")).toEqual({
      label: "Memenuhi",
      tone: "ok",
    });
    expect(formatEligibilitySummary("belum_layak")).toEqual({
      label: "Belum memenuhi",
      tone: "danger",
    });
    expect(formatEligibilitySummary("perlu_upaya")).toEqual({
      label: "Perlu upaya",
      tone: "warn",
    });
    expect(formatEligibilitySummary(null)).toEqual({
      label: "Belum dicek",
      tone: "neutral",
    });

    expect(
      formatSkillScoreSummary(
        makeCard({
          eligibilityOverall: "layak",
          skillScore: 0.76,
          hasSkillCriteria: true,
        }),
      ),
    ).toEqual({ label: "76%", percent: 76 });
    expect(
      formatSkillScoreSummary(
        makeCard({
          eligibilityOverall: "layak",
          skillScore: null,
          hasSkillCriteria: false,
        }),
      ),
    ).toEqual({ label: "Tidak disebutkan", percent: null });
    expect(formatSkillScoreSummary(makeCard())).toEqual({
      label: "Belum dicek",
      percent: null,
    });

    const today = new Date(2027, 0, 18); // 18 Jan 2027
    expect(formatDeadlineSummary("2027-01-20", today)).toEqual({
      dateText: "20 Jan 2027",
      relativeText: "2 hari lagi",
      warn: true,
    });

    expect(formatProgressSummary(makeCard({ done: 3, total: 5 }))).toEqual({
      label: "3/5 tugas (60%)",
      percent: 60,
    });
    expect(formatProgressSummary(makeCard({ done: 0, total: 0 }))).toEqual({
      label: "Belum ada tugas",
      percent: 0,
    });
  });
});
