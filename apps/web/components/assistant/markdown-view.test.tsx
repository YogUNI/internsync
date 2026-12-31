// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MarkdownView } from "./markdown-view";

afterEach(cleanup);

describe("MarkdownView safe renderer (MAT-24)", () => {
  it("renders bold, lists, inline code, and clickable INTERNSYNC routes safely without XSS", () => {
    const navSpy = vi.fn();
    render(
      <MarkdownView
        text={
          "**Langkah Awal** yang *kamu* bisa mulai\n\n- Lengkapi profil di `/akun`\n- Cek lowongan di /beranda\n\n1. Latihan di `/latihan`\n\n<script>alert('xss')</script>"
        }
        onNavigate={navSpy}
      />,
    );

    expect(screen.getByText("Langkah Awal").tagName).toBe("STRONG");
    expect(screen.getByText("kamu").tagName).toBe("EM");
    expect(screen.getByText("<script>alert('xss')</script>")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "/akun" }));
    fireEvent.click(screen.getByRole("button", { name: "/latihan" }));
    expect(navSpy).toHaveBeenCalledWith("/akun");
    expect(navSpy).toHaveBeenCalledWith("/latihan");
  });

  it("recognizes /bedah, /lowongan, /portofolio routes and renders thin streaming caret only when text exists", () => {
    const navSpy = vi.fn();
    const { container, rerender } = render(
      <MarkdownView text="" streaming onNavigate={navSpy} />,
    );
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId("assistant-streaming-caret")).toBeNull();

    rerender(
      <MarkdownView
        text="Cek `/bedah`, cari peluang di /lowongan, atau rapikan /portofolio kamu."
        streaming
        onNavigate={navSpy}
      />,
    );

    expect(screen.getByTestId("assistant-streaming-caret")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "/bedah" }));
    fireEvent.click(screen.getByRole("button", { name: "/lowongan" }));
    fireEvent.click(screen.getByRole("button", { name: "/portofolio" }));
    expect(navSpy).toHaveBeenCalledWith("/bedah");
    expect(navSpy).toHaveBeenCalledWith("/lowongan");
    expect(navSpy).toHaveBeenCalledWith("/portofolio");
  });
});
