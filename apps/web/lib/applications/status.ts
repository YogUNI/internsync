/** Application status board rules (docs/01, docs/11 C18, docs/13 D10, docs/22 Step 1). */

export const APPLICATION_STATUSES = [
  "saved",
  "preparing",
  "ready",
  "applied",
  "interview",
  "result",
  "withdrawn",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const STATUS_LABEL: Record<ApplicationStatus, string> = {
  saved: "Tersimpan",
  preparing: "Persiapan",
  ready: "Siap",
  applied: "Dilamar",
  interview: "Wawancara",
  result: "Hasil",
  withdrawn: "Diarsipkan",
};

/** Columns shown on the board; `withdrawn` lives in its own archive section below. */
export const BOARD_COLUMNS: ApplicationStatus[] = [
  "saved",
  "preparing",
  "ready",
  "applied",
  "interview",
  "result",
];

const ACTIVE_FLOW: ApplicationStatus[] = [
  "saved",
  "preparing",
  "ready",
  "applied",
  "interview",
  "result",
];

export function statusLabel(status: string): string {
  return STATUS_LABEL[status as ApplicationStatus] ?? status;
}

/**
 * Natural next step for the 1-click progression button on a card.
 * `withdrawn` restores to `saved`; `result` has no forward step.
 */
export function nextStage(from: ApplicationStatus): ApplicationStatus | null {
  if (from === "withdrawn") return "saved";
  const index = ACTIVE_FLOW.indexOf(from);
  if (index < 0 || index >= ACTIVE_FLOW.length - 1) return null;
  return ACTIVE_FLOW[index + 1];
}

/** Context-aware label for moving an application to `withdrawn`. */
export function withdrawActionLabel(from: ApplicationStatus): string {
  if (from === "applied" || from === "interview") {
    return "Tarik lamaran";
  }
  return "Arsipkan / batalkan";
}

/**
 * Flexible student-friendly transitions mirrored in Postgres `application_can_move`:
 * - Active stages (`saved`..`interview`): may move forward or backward to any other
 *   active stage (`saved`..`result`) or archive (`withdrawn`).
 * - `result`: may step back to `interview` if misclicked; cannot withdraw.
 * - `withdrawn`: may restore back to `saved` ("Tersimpan").
 */
export function canMove(from: ApplicationStatus, to: ApplicationStatus): boolean {
  if (from === to) return false;
  if (
    from === "saved" ||
    from === "preparing" ||
    from === "ready" ||
    from === "applied" ||
    from === "interview"
  ) {
    return APPLICATION_STATUSES.includes(to);
  }
  if (from === "result") {
    return to === "interview";
  }
  if (from === "withdrawn") {
    return to === "saved";
  }
  return false;
}

export function allowedMoves(from: ApplicationStatus): ApplicationStatus[] {
  return APPLICATION_STATUSES.filter((to) => canMove(from, to));
}
