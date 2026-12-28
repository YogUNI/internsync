import { describe, expect, it } from "vitest";

import type { PlanTask } from "@/lib/api/client";

import {
  buildPlanIcs,
  countExportableEvents,
  escapeIcsText,
  foldIcsLine,
} from "./ics";

const FIXED_NOW = new Date("2026-12-28T08:30:00Z");

const SAMPLE_TASKS: PlanTask[] = [
  {
    id: "t-done",
    title: "Cek syarat awal",
    description: null,
    due_date: "2026-12-29",
    status: "done",
    source: "template",
    template_key: "cek_syarat",
    sort_order: 0,
    urgent: false,
  },
  {
    id: "t-todo-dated",
    title: "Minta surat pengantar, cap prodi; legalisir",
    description: "Bawa KTM & transkrip\nTanyakan jadwal tanda tangan kaprodi",
    due_date: "2026-12-31",
    status: "todo",
    source: "guide",
    template_key: null,
    sort_order: 1,
    urgent: true,
  },
  {
    id: "t-todo-nodate",
    title: "Latihan wawancara",
    description: null,
    due_date: null,
    status: "todo",
    source: "user",
    template_key: null,
    sort_order: 2,
    urgent: false,
  },
];

describe("plan .ics exporter (RFC 5545)", () => {
  it("escapes RFC 5545 special characters cleanly", () => {
    expect(escapeIcsText("A, B; C\\D\nBaris 2")).toBe("A\\, B\\; C\\\\D\\nBaris 2");
  });

  it("folds lines longer than 75 UTF-8 octets with CRLF + space", () => {
    const longLine = `SUMMARY:${"Persiapan dokumen magang kampus ".repeat(4)}`;
    const folded = foldIcsLine(longLine);
    const parts = folded.split("\r\n");
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) {
      expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    }
    expect(parts.slice(1).every((part) => part.startsWith(" "))).toBe(true);
  });

  it("builds valid CRLF VCALENDAR with deadline + unfinished dated tasks, skipping done and undated tasks", () => {
    const result = buildPlanIcs({
      postingId: "post-123",
      title: "PR Intern",
      company: "PT Contoh Media",
      deadline: "2027-01-20",
      tasks: SAMPLE_TASKS,
      now: FIXED_NOW,
    });

    expect(result).not.toBeNull();
    expect(result!.eventCount).toBe(2); // 1 deadline + 1 unfinished dated task
    expect(result!.filename).toBe("jadwal-pr-intern-pt-contoh-media.ics");

    const { content } = result!;
    expect(content.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(content.endsWith("END:VCALENDAR\r\n")).toBe(true);
    // No em-dash in exported text
    expect(content).not.toContain("—");

    // Unfold for easier substring assertions
    const unfolded = content.replace(/\r\n /g, "");
    expect(unfolded).toContain("DTSTAMP:20261228T083000Z");

    // Deadline event
    expect(unfolded).toContain("UID:internsync-post-123-deadline@internsync.id");
    expect(unfolded).toContain("DTSTART;VALUE=DATE:20270120");
    expect(unfolded).toContain("DTEND;VALUE=DATE:20270121");
    expect(unfolded).toContain("SUMMARY:Tenggat lamaran: PR Intern (PT Contoh Media)");

    // Year-boundary rollover for 2026-12-31 -> 2027-01-01
    expect(unfolded).toContain("UID:internsync-post-123-task-t-todo-dated@internsync.id");
    expect(unfolded).toContain("DTSTART;VALUE=DATE:20261231");
    expect(unfolded).toContain("DTEND;VALUE=DATE:20270101");
    expect(unfolded).toContain(
      "SUMMARY:Minta surat pengantar\\, cap prodi\\; legalisir (PR Intern (PT Contoh Media))",
    );
    expect(unfolded).toContain("TRIGGER:-P1D");

    // Skipped tasks must NOT appear
    expect(unfolded).not.toContain("t-done");
    expect(unfolded).not.toContain("Cek syarat awal");
    expect(unfolded).not.toContain("t-todo-nodate");
    expect(unfolded).not.toContain("Latihan wawancara");
  });

  it("handles leap-year rollover accurately (2028-02-29 -> 2028-03-01)", () => {
    const result = buildPlanIcs({
      postingId: "leap",
      title: "Backend Intern",
      company: null,
      deadline: "2028-02-29",
      tasks: [],
      now: FIXED_NOW,
    });
    expect(result).not.toBeNull();
    expect(result!.content).toContain("DTSTART;VALUE=DATE:20280229");
    expect(result!.content).toContain("DTEND;VALUE=DATE:20280301");
  });

  it("returns null and counts 0 when there is no deadline and no unfinished dated task", () => {
    const doneAndUndated = [SAMPLE_TASKS[0], SAMPLE_TASKS[2]];
    expect(countExportableEvents(null, doneAndUndated)).toBe(0);
    expect(
      buildPlanIcs({
        postingId: "empty",
        title: "Design Intern",
        company: null,
        deadline: null,
        tasks: doneAndUndated,
        now: FIXED_NOW,
      }),
    ).toBeNull();
  });
});
