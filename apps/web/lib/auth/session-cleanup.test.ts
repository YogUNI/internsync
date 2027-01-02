// @vitest-environment jsdom

import { describe, expect, it } from "vitest";

import { clearClientSessionStorage } from "./session-cleanup";

describe("clearClientSessionStorage (L-03 shared device sign-out hygiene)", () => {
  it("removes assistant history, guest extraction ticket, and ephemeral session keys", () => {
    window.localStorage.setItem("internsync_assistant_history_v1", '{"sessions":[]}');
    window.localStorage.setItem("internsync:guest-extraction", '{"ticket":"abc"}');
    window.localStorage.setItem("unrelated_pref", "keep");
    window.sessionStorage.setItem("internsync_tab_presence_id", "tab-123");
    window.sessionStorage.setItem("internsync_assistant_tooltip_dismissed_v1", "1");

    clearClientSessionStorage();

    expect(window.localStorage.getItem("internsync_assistant_history_v1")).toBeNull();
    expect(window.localStorage.getItem("internsync:guest-extraction")).toBeNull();
    expect(window.localStorage.getItem("unrelated_pref")).toBe("keep");
    expect(window.sessionStorage.getItem("internsync_tab_presence_id")).toBeNull();
    expect(
      window.sessionStorage.getItem("internsync_assistant_tooltip_dismissed_v1"),
    ).toBeNull();
  });
});
