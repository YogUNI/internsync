"use client";

import { AppWorkspaceShell } from "./app-workspace-shell";

/**
 * Backward-compatible header export delegating to the Deep Navy Studio Workspace Shell.
 */
export function AppHeader({ email }: { email: string | null }) {
  return <AppWorkspaceShell email={email} />;
}
