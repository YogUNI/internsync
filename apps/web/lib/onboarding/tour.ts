export type TourPlacement = "right" | "bottom" | "top" | "top-left" | "center";

export type TourStep = {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  /** Ordered CSS selectors: first visible match wins (supports desktop + mobile fallbacks). */
  selectors: readonly string[];
  desktopPlacement: TourPlacement;
  mobilePlacement: TourPlacement;
};

export const TOUR_STORAGE_KEY = "internsync_onboarding_tour_v1";
export const TOUR_PENDING_KEY = "internsync_onboarding_tour_pending_v1";
export const TOUR_START_EVENT = "internsync:onboarding-tour:start";

/**
 * 4 concise, plain-Indonesian spotlight steps for new non-IT students (MAT-26C / G1.3).
 * Maximum 4 steps, 1 clear sentence per step, zero jargon, zero em-dash.
 */
export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: "sidebar-nav",
    eyebrow: "Peta ruang kerja",
    title: "Semua fitur tersusun urut di sini",
    body: "Dari Beranda, eksplor dan bedah lowongan, pantau papan lamaran, sampai latihan wawancara 3D.",
    selectors: [
      '[data-tour-target="sidebar-nav"]',
      '[data-testid="mobile-menu-trigger"]',
    ],
    desktopPlacement: "right",
    mobilePlacement: "bottom",
  },
  {
    id: "quick-actions",
    eyebrow: "Pintasan utama",
    title: "Pilih fitur tanpa pusing mencari",
    body: "Klik kartu fitur atau tombol Bedah lowongan untuk membaca 17 syarat dan cek kecocokan profilmu.",
    selectors: [
      '[data-tour-target="quick-actions"]',
      '[data-tour-target="bedah-cta"]',
    ],
    desktopPlacement: "top",
    mobilePlacement: "bottom",
  },
  {
    id: "nav-execution",
    eyebrow: "Eksekusi lamaran",
    title: "Pantau tenggat dan latihan wawancara",
    body: "Simpan lamaran di Papan Lamaran agar tenggat terjaga, lalu latih jawaban STAR di Ruang Latihan 3D.",
    selectors: [
      '[data-tour-target="nav-execution"]',
      '[data-tour-target="mobile-tab-bar"]',
    ],
    desktopPlacement: "right",
    mobilePlacement: "top",
  },
  {
    id: "assistant-launcher",
    eyebrow: "Asisten pintar",
    title: "Ketik santai kalau butuh bantuan",
    body: "Klik maskot di pojok kanan bawah kapan saja untuk tanya tips magang atau minta bantu ubah profil.",
    selectors: [
      '[data-tour-target="assistant-launcher"]',
      '[data-testid="assistant-launcher"]',
    ],
    desktopPlacement: "top-left",
    mobilePlacement: "top-left",
  },
];

export type RectLike = {
  top: number;
  left: number;
  width: number;
  height: number;
};

export type SpotlightGeometry = {
  cutout: RectLike | null;
  popover: {
    top: number;
    left: number;
    width: number;
  };
};

export function hasCompletedTour(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(TOUR_STORAGE_KEY) === "done";
  } catch {
    return false;
  }
}

export function markTourCompleted(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TOUR_STORAGE_KEY, "done");
  } catch {
    // Ignore storage errors (private browsing)
  }
}

export function resetTourCompletion(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(TOUR_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function setPendingTourStart(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(TOUR_PENDING_KEY, "1");
  } catch {
    // Ignore storage errors
  }
}

export function consumePendingTourStart(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const pending = window.sessionStorage.getItem(TOUR_PENDING_KEY) === "1";
    if (pending) {
      window.sessionStorage.removeItem(TOUR_PENDING_KEY);
    }
    return pending;
  } catch {
    return false;
  }
}

export function dispatchTourStart(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(TOUR_START_EVENT));
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * Pure geometry calculator for the Spotlight cutout & tooltip popover.
 * Guarantees the popover stays 100% inside the viewport across 390px mobile and desktop.
 */
export function computeSpotlightLayout(
  targetRect: RectLike | null,
  viewport: { width: number; height: number },
  popoverHeight: number,
  preferredPlacement: TourPlacement,
): SpotlightGeometry {
  const margin = 12;
  const gap = 14;
  const padding = 8;
  const popoverWidth = Math.min(368, Math.max(260, viewport.width - margin * 2));
  const safeHeight = Math.min(popoverHeight, viewport.height - margin * 2);

  if (!targetRect || targetRect.width <= 0 || targetRect.height <= 0) {
    return {
      cutout: null,
      popover: {
        top: clamp(
          Math.round((viewport.height - safeHeight) / 2),
          margin,
          viewport.height - safeHeight - margin,
        ),
        left: clamp(
          Math.round((viewport.width - popoverWidth) / 2),
          margin,
          viewport.width - popoverWidth - margin,
        ),
        width: popoverWidth,
      },
    };
  }

  const cutLeft = clamp(targetRect.left - padding, 4, viewport.width - 16);
  const cutTop = clamp(targetRect.top - padding, 4, viewport.height - 16);
  const cutRight = clamp(
    targetRect.left + targetRect.width + padding,
    cutLeft + 12,
    viewport.width - 4,
  );
  const cutBottom = clamp(
    targetRect.top + targetRect.height + padding,
    cutTop + 12,
    viewport.height - 4,
  );
  const cutout: RectLike = {
    top: Math.round(cutTop),
    left: Math.round(cutLeft),
    width: Math.round(cutRight - cutLeft),
    height: Math.round(cutBottom - cutTop),
  };

  let top = Math.round((viewport.height - safeHeight) / 2);
  let left = Math.round((viewport.width - popoverWidth) / 2);

  if (
    preferredPlacement === "right" &&
    cutout.left + cutout.width + gap + popoverWidth + margin <= viewport.width
  ) {
    left = cutout.left + cutout.width + gap;
    top = cutout.top + Math.round((cutout.height - safeHeight) / 2);
  } else if (preferredPlacement === "top-left") {
    left = cutout.left + cutout.width - popoverWidth;
    if (cutout.top - gap - safeHeight >= margin) {
      top = cutout.top - gap - safeHeight;
    } else {
      top = cutout.top + cutout.height + gap;
    }
  } else if (preferredPlacement === "top") {
    left = cutout.left + Math.round((cutout.width - popoverWidth) / 2);
    if (cutout.top - gap - safeHeight >= margin) {
      top = cutout.top - gap - safeHeight;
    } else if (cutout.top + cutout.height + gap + safeHeight <= viewport.height - margin) {
      top = cutout.top + cutout.height + gap;
    } else {
      // Target is tall (e.g. feature grid); dock cleanly at top-right of viewport
      top = margin + 68;
      left = viewport.width - popoverWidth - margin;
    }
  } else if (preferredPlacement === "bottom") {
    left = cutout.left + Math.round((cutout.width - popoverWidth) / 2);
    if (cutout.top + cutout.height + gap + safeHeight <= viewport.height - margin) {
      top = cutout.top + cutout.height + gap;
    } else {
      top = cutout.top - gap - safeHeight;
    }
  }

  return {
    cutout,
    popover: {
      top: Math.round(clamp(top, margin, viewport.height - safeHeight - margin)),
      left: Math.round(clamp(left, margin, viewport.width - popoverWidth - margin)),
      width: Math.round(popoverWidth),
    },
  };
}
