/** Application status board rules (docs/01, docs/13 D10). */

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
  withdrawn: "Ditarik",
};

/** Columns shown on the board; `withdrawn` lives in its own list elsewhere. */
export const BOARD_COLUMNS: ApplicationStatus[] = [
  "saved",
  "preparing",
  "ready",
  "applied",
  "interview",
  "result",
];

const FLOW: ApplicationStatus[] = [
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
 * Moves are forward one step at a time (`saved → preparing → ready → applied →
 * interview → result`); `withdrawn` is reachable from any status before
 * `result`, and is terminal. Nothing moves out of `result` or `withdrawn`.
 */
export function canMove(from: ApplicationStatus, to: ApplicationStatus): boolean {
  if (from === to) return false;
  if (from === "result" || from === "withdrawn") return false;
  if (to === "withdrawn") return true;
  const index = FLOW.indexOf(from);
  return index >= 0 && FLOW[index + 1] === to;
}

export function allowedMoves(from: ApplicationStatus): ApplicationStatus[] {
  return APPLICATION_STATUSES.filter((to) => canMove(from, to));
}