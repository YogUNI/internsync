// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { OpportunitiesResponse } from "@/lib/api/opportunities";
import { consumeBedahPrefill } from "@/lib/opportunities/format";

import { LowonganClient } from "./lowongan-client";

const pushMock = vi.fn();
const replaceMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/auth/use-access-token", () => ({
  useAccessToken: () => ({ token: "jwt-token", ready: true }),
}));

const fetchOpportunitiesMock = vi.fn();
vi.mock("@/lib/api/opportunities", () => ({
  fetchOpportunities: (...args: unknown[]) => fetchOpportunitiesMock(...args),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.sessionStorage.clear();
});

const SAMPLE_RESPONSE: OpportunitiesResponse = {
  items: [
    {
      id: "opp-1",
      slug: "curated-paragon-digital-marketing",
      title: "Digital Marketing Intern",
      company: "ParagonCorp",
      domain: "pemasaran",
      location: "Jakarta Selatan",
      work_mode: "hybrid",
      program_type: "mandiri",
      min_semester: 5,
      min_gpa: 3.0,
      duration_months: 6,
      majors: ["ilmu komunikasi", "pemasaran"],
      skills: ["Digital Marketing", "Copywriting", "Canva"],
      required_documents: ["cv", "portofolio"],
      deadline: null,
      source_platform: "Karir Resmi",
      source_url: "https://career.paragon-innovation.com/",
      source_type: "curated",
      description: "Program magang Digital Marketing untuk kampanye digital dan konten.",
      match: {
        score: 92,
        label: "sangat_cocok",
        reasons: ["Jurusan cocok langsung", "3/3 keterampilan cocok"],
        matched_skills: ["digital marketing", "copywriting", "canva"],
        missing_skills: [],
        major_fit: "exact",
        semester_fit: "ok",
        gpa_fit: "ok",
      },
      keyword_score: 0,
    },
  ],
  total: 1,
  radar_links: [
    {
      platform: "glints",
      label: "Cari di Glints Magang",
      query: "digital marketing",
      url: "https://glints.com/id/lowongan-kerja?jobTypes=INTERNSHIP&keyword=digital+marketing",
    },
    {
      platform: "instagram",
      label: "Radar Postingan Instagram",
      query: "magang digital marketing",
      url: "https://www.google.com/search?q=site%3Ainstagram.com",
    },
  ],
  sources_used: ["curated"],
  google_cse_active: false,
  profile_applied: true,
  from_cache: false,
};

function renderWithQuery() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <LowonganClient />
    </QueryClientProvider>,
  );
}

describe("LowonganClient (Eksplor Magang G2.3)", () => {
  it("renders profile-matched opportunities, source links, radar links, and triggers 1-click Bedah prefill", async () => {
    fetchOpportunitiesMock.mockResolvedValue(SAMPLE_RESPONSE);

    renderWithQuery();

    await waitFor(() => {
      expect(screen.getByText("Digital Marketing Intern")).toBeInTheDocument();
    });

    expect(screen.getByTestId("opportunity-match-badge")).toHaveTextContent(
      "92% · Sangat cocok",
    );
    expect(
      screen.getByText("Diurutkan otomatis sesuai profilmu"),
    ).toBeInTheDocument();
    // Case-insensitive skill highlight (B-05): "Digital Marketing" matches "digital marketing"
    expect(screen.getByText("Digital Marketing").className).toContain("bg-ok-bg");
    expect(screen.getByRole("link", { name: /Buka sumber/i })).toHaveAttribute(
      "href",
      "https://career.paragon-innovation.com/",
    );
    expect(screen.getByTestId("smart-radar-panel")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Radar Postingan Instagram/i }),
    ).toHaveAttribute("href", "https://www.google.com/search?q=site%3Ainstagram.com");

    // 1-click Bedah & Cek Kelayakan saves structured prefill and routes to /bedah
    fireEvent.click(
      screen.getByRole("button", { name: /Bedah & Cek Kelayakan/i }),
    );
    expect(pushMock).toHaveBeenCalledWith("/bedah");
    const prefill = consumeBedahPrefill();
    expect(prefill).not.toBeNull();
    expect(prefill?.text).toContain("Digital Marketing Intern");
    expect(prefill?.text).toContain("ParagonCorp");
  });

  it("submits keyword search, updates domain filter, and displays honest empty state when no match", async () => {
    fetchOpportunitiesMock.mockResolvedValue({
      ...SAMPLE_RESPONSE,
      items: [],
      total: 0,
    });

    renderWithQuery();

    await waitFor(() => {
      expect(screen.getByTestId("lowongan-empty-state")).toBeInTheDocument();
    });

    const input = screen.getByLabelText("Kata kunci pencarian lowongan magang");
    fireEvent.change(input, { target: { value: "ui ux" } });
    fireEvent.submit(input.closest("form")!);

    fireEvent.click(screen.getByRole("button", { name: "Desain" }));

    await waitFor(() => {
      const calls = fetchOpportunitiesMock.mock.calls;
      const lastQuery = calls[calls.length - 1][0] as {
        q: string;
        domain: string;
      };
      expect(lastQuery.q).toBe("ui ux");
      expect(lastQuery.domain).toBe("desain");
    });
  });
});
