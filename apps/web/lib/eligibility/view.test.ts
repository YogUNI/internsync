import { describe, expect, it } from "vitest";

import type { EligibilityRun } from "@/lib/api/client";

import {
  actionHref,
  banner,
  criteriaView,
  formatNumber,
  matchPercent,
  profileIsEmpty,
  skillPriorityLabel,
  skillRows,
  skillScorePercent,
  toneForStatus,
} from "./view";

function run(overrides: Partial<EligibilityRun> = {}): EligibilityRun {
  return {
    run_id: "run-1",
    posting_id: "posting-1",
    overall: "perlu_verifikasi",
    skill_score: 0.7778,
    engine_version: "e1",
    criteria: [
      {
        criterion: "min_semester",
        kind: "hard",
        status: "pass",
        requirement: "minimal semester 5",
        profile_value: "6",
        reason_code: "semester_ok",
        action_code: null,
      },
      {
        criterion: "document:portofolio",
        kind: "hard",
        status: "fail",
        requirement: "Dokumen: CV, portofolio",
        profile_value: "",
        reason_code: "doc_missing",
        action_code: "make_portfolio",
      },
      {
        criterion: "min_gpa",
        kind: "hard",
        status: "unknown",
        requirement: "",
        profile_value: "",
        reason_code: "profile_missing",
        action_code: "complete_profile",
      },
      {
        criterion: "accepted_majors",
        kind: "hard",
        status: "not_applicable",
        requirement: "",
        profile_value: "Ilmu Komunikasi",
        reason_code: "requirement_not_stated",
        action_code: null,
      },
    ],
    skill_breakdown: [
      { skill: "Excel", weight: 0.5, match: 1, via: "exact" },
      { skill: "Canva", weight: 0.2, match: 0, via: "none" },
    ],
    ...overrides,
  };
}

describe("eligibility view helpers", () => {
  it("maps every status to a tone and treats requirement_not_stated as neutral", () => {
    expect(toneForStatus("pass")).toBe("ok");
    expect(toneForStatus("fail")).toBe("danger");
    expect(toneForStatus("unknown")).toBe("warn");
    expect(toneForStatus("unknown", "requirement_not_stated")).toBe("neutral");
    expect(toneForStatus("not_applicable")).toBe("neutral");
  });

  it("turns codes into Indonesian labels, reasons, blocker flags and actions", () => {
    const [semester, portfolio, , major] = criteriaView(run(), "posting-1");
    expect(semester.title).toBe("Semester minimum");
    expect(semester.reason).toBe(
      "Kamu semester 6, syaratnya minimal semester 5.",
    );
    expect(semester.action).toBeNull();
    expect(semester.isUnstated).toBe(false);

    expect(portfolio.title).toBe("Portofolio");
    expect(portfolio.reason).toBe(
      "Dokumen ini belum kamu tandai sebagai milikmu.",
    );
    expect(portfolio.action).toEqual({
      label: "Susun portofolio dari karya terbaikmu.",
      href: "/peta/posting-1",
    });
    expect(portfolio.isProfileBlocker).toBe(false);
    expect(major.isUnstated).toBe(true);
  });

  it("routes follow-up actions cleanly (/akun#edit-profil, /lowongan, /peta)", () => {
    expect(actionHref("complete_profile", "p")).toBe("/akun#edit-profil");
    expect(actionHref("wait_semester", "p")).toBe("/lowongan");
    expect(actionHref("choose_other_posting", "p")).toBe("/lowongan");
    expect(actionHref("consider_other_posting", "p")).toBe("/lowongan");
    expect(actionHref("make_cv", "abc")).toBe("/peta/abc");
  });

  it("hides internal document codes and localises decimals", () => {
    const [, portfolio] = criteriaView(run(), "posting-1");
    expect(portfolio.requirement).toBe("");
    expect(portfolio.profileValue).toBe("");

    const [gpa] = criteriaView(
      run({
        criteria: [
          {
            criterion: "min_gpa",
            kind: "hard",
            status: "pass",
            requirement: "IPK minimal 3.00",
            profile_value: "3.45",
            reason_code: "gpa_ok",
            action_code: null,
          },
        ],
      }),
      "posting-1",
    );
    expect(gpa.reason).toBe("IPK kamu 3,45, syaratnya IPK minimal 3,00.");
    expect(gpa.requirement).toBe("IPK minimal 3,00");
    expect(gpa.profileValue).toBe("3,45");
  });

  it("formats numbers with a decimal comma but leaves text alone", () => {
    expect(formatNumber("3.45")).toBe("3,45");
    expect(formatNumber("semester 5")).toBe("semester 5");
    expect(formatNumber("")).toBe("");
    expect(formatNumber("v1.0 meeting")).toBe("v1,0 meeting");
  });

  it("describes the banner per overall value", () => {
    expect(banner(run({ overall: "layak" }))).toMatchObject({
      tone: "ok",
      title: "Kamu memenuhi syarat",
    });
    expect(banner(run({ overall: "belum_layak" }))).toMatchObject({
      tone: "danger",
      title: "Belum memenuhi",
    });
    expect(banner(run())).toMatchObject({
      tone: "warn",
      title: "Hampir memenuhi",
    });
  });

  it("formats skill rows with Indonesian via and human priority labels", () => {
    const rows = skillRows(run());
    expect(rows[0]).toMatchObject({
      skill: "Excel",
      priorityLabel: "Skill utama",
      viaLabel: "Cocok persis",
    });
    expect(rows[1]).toMatchObject({
      priorityLabel: "Skill pendukung",
      viaLabel: "Belum cocok",
    });
    expect(skillPriorityLabel(0.5)).toBe("Skill utama");
    expect(skillPriorityLabel(0.2)).toBe("Skill pendukung");
  });

  it("detects an empty profile only when every evaluated criterion is profile_missing", () => {
    expect(profileIsEmpty(run())).toBe(false);
    expect(
      profileIsEmpty(
        run({
          criteria: [
            {
              criterion: "min_semester",
              kind: "hard",
              status: "unknown",
              requirement: "minimal semester 5",
              profile_value: "",
              reason_code: "profile_missing",
              action_code: "complete_profile",
            },
            {
              criterion: "accepted_majors",
              kind: "hard",
              status: "not_applicable",
              requirement: "",
              profile_value: "",
              reason_code: "requirement_not_stated",
              action_code: null,
            },
          ],
        }),
      ),
    ).toBe(true);
  });

  it("clamps percentages", () => {
    expect(skillScorePercent(0.7778)).toBe(78);
    expect(matchPercent(1)).toBe(100);
    expect(matchPercent(-1)).toBe(0);
    expect(matchPercent(2)).toBe(100);
  });
});
