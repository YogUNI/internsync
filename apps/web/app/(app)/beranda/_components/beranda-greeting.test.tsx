// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BerandaGreeting } from "./beranda-greeting";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("BerandaGreeting (Open Editorial Header + One-Shot Typewriter)", () => {
  it("renders greeting, full screen-reader subtitle, and clickable telemetry pills for signed-in users", () => {
    vi.useFakeTimers();
    render(
      <BerandaGreeting
        timeGreeting="Selamat sore"
        dateLabel="Rabu, 30 Des"
        firstName="Yoga"
        isSignedIn
        completionPct={100}
        activeCount={3}
        practiceCount={6}
      />,
    );

    expect(screen.getByRole("heading", { name: "Halo, Yoga." })).toBeInTheDocument();
    expect(screen.getByText("Selamat sore")).toBeInTheDocument();
    expect(screen.getByText("Rabu, 30 Des")).toBeInTheDocument();
    expect(
      screen.getByText(/Siap bedah syarat lowongan, cek peluang cocok profil/),
    ).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /Profil/i })).toHaveAttribute(
      "href",
      "/akun#edit-profil",
    );
    expect(screen.getByRole("link", { name: /Lamaran/i })).toHaveAttribute("href", "/papan");
    expect(screen.getByRole("link", { name: /Latihan/i })).toHaveAttribute("href", "/latihan");

    // Advance timers so one-shot typing finishes cleanly
    act(() => {
      vi.advanceTimersByTime(4000);
    });
  });

  it("shows guest sign-in pill cleanly when signed out", () => {
    render(
      <BerandaGreeting
        timeGreeting="Selamat pagi"
        dateLabel="Rabu, 30 Des"
        firstName={null}
        isSignedIn={false}
        completionPct={0}
        activeCount={0}
        practiceCount={0}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Siapkan lamaran magangmu dengan terarah." }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Mode tamu · Masuk untuk simpan progres/i }),
    ).toHaveAttribute("href", "/masuk");
  });
});
