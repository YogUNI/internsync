// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { OfflineBanner } from "./offline-banner";

afterEach(cleanup);

describe("OfflineBanner (UX-17)", () => {
  it("stays hidden when online, appears on offline event, and confirms reconnect", () => {
    render(<OfflineBanner />);
    expect(screen.queryByTestId("offline-banner")).toBeNull();

    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    const banner = screen.getByTestId("offline-banner");
    expect(banner).toHaveTextContent(/Koneksi internet terputus/);

    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.getByTestId("offline-banner")).toHaveTextContent(
      /Kembali tersambung/i,
    );
  });
});
