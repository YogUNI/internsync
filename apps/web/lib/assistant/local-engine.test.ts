import { describe, expect, it } from "vitest";

import { ASSISTANT_INTENTS } from "./action-protocol";
import { parseUtteranceLocally } from "./local-engine";
import { normalizeSlang } from "./slang-normalizer";

describe("browser-local Indonesian Assistant NLP engine (MAT-16, MAT-18)", () => {
  it("normalizes student slang, stretching, possessives, and bounded typos while preserving URLs", () => {
    const norm = normalizeSlang(
      "tlg cekin loker yg deadlinenya mepetttt dong https://bit.ly/MagangTI",
    );
    expect(norm.tokens).toContain("tolong");
    expect(norm.tokens).toContain("cek");
    expect(norm.tokens).toContain("lowongan");
    expect(norm.tokens).toContain("tenggat");
    expect(norm.tokens).toContain("dekat");
    expect(norm.tokens).toContain("https://bit.ly/MagangTI");

    const typo = normalizeSlang("perbariu profl aku");
    expect(typo.tokens).toContain("perbarui");
    expect(typo.tokens).toContain("profil");
  });

  it("classifies all 12 in-scope intents + out_of_scope with valid Zod output", () => {
    expect(ASSISTANT_INTENTS).toHaveLength(13);

    const cases: [string, string, Record<string, unknown>][] = [
      [
        "gw anak TI smt 6 ipk 3,84 skill nambah react sm fastapi",
        "update_profile",
        { semester: 6, gpa: 3.84, program_name: "teknik informatika" },
      ],
      [
        "tambahin pengalaman magang frontend di PT Karya Digital Jan 2025 - Jun 2025",
        "add_experience",
        { organization: "PT Karya Digital" },
      ],
      [
        "tolong bedah lowongan ini https://karir.contoh.id/intern-data",
        "extract_posting",
        { source_type: "url", url: "https://karir.contoh.id/intern-data" },
      ],
      ["gw layak gak buat loker PR tadi?", "check_eligibility", {}],
      ["cek dong loker yg deadlinenya mepet dalam 5 hari", "list_urgent", { days_threshold: 5 }],
      ["tlg pindahin loker PR intern ke dilamar", "move_application", { target_status: "applied" }],
      ["udah kelar bikin cv buat loker raksa", "toggle_task", { done: true, task_query: "cv" }],
      ["apa aja yg blm gw kerjain buat loker ini?", "check_plan", {}],
      ["buka halaman papan dong", "navigate", { route: "/papan" }],
      [
        "gas latihan interview gaya tegas buat posisi backend",
        "start_practice",
        { scenario: "wawancara", style: "tegas" },
      ],
      ["apakah profil dan IPK aku dikirim ke AI?", "explain_feature", { topic: "privasi" }],
      ["eh salah, batalin yg barusan dong", "undo_last_action", {}],
      ["tolong buatin makalah tentang harga bitcoin hari ini dong", "out_of_scope", {}],
    ];

    for (const [text, expectedIntent, expectedSlots] of cases) {
      const parsed = parseUtteranceLocally(text);
      expect(parsed.intent).toBe(expectedIntent);
      for (const [k, v] of Object.entries(expectedSlots)) {
        expect(parsed.slots[k]).toEqual(v);
      }
    }
  });

  it("enforces Level 3 sensitive_confirm on withdrawing applications and clarification on low confidence", () => {
    const withdraw = parseUtteranceLocally("tarik lamaran frontend ke ditarik");
    expect(withdraw.intent).toBe("move_application");
    expect(withdraw.safetyLevel).toBe("sensitive_confirm");

    const vague = parseUtteranceLocally("magang");
    expect(vague.needsClarification).toBe(true);
    expect(vague.actionPlan).toEqual([]);
    expect(vague.clarificationOptions.length).toBeGreaterThan(0);
  });

  it("handles formal GPA wording, possessive typos, nested posting queries, and mark-applied phrasing", () => {
    expect(parseUtteranceLocally("Tolong perbarui IPK saya menjadi 3,65 pada profil.").slots.gpa).toBe(
      3.65,
    );
    expect(parseUtteranceLocally("cekin lowongan yg teggatnya dekat").intent).toBe("list_urgent");
    expect(parseUtteranceLocally("gw layak gak buat loker PR tadi?").slots.posting_query).toBe("pr");
    expect(
      parseUtteranceLocally("cek kelayakan aku untuk lowongan frontend intern").slots.posting_query,
    ).toBe("frontend intern");
    const applied = parseUtteranceLocally("tandai lowongan data analyst sudah dilamar");
    expect(applied.intent).toBe("move_application");
    expect(applied.slots.target_status).toBe("applied");
    expect(applied.slots.posting_query).toBe("data analyst");
  });
});
