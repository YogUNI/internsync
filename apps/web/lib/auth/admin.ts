/**
 * Internal INTERNSYNC team admin role helpers (ADR 0019 / docs/21).
 *
 * Security rule: ONLY trust `app_metadata.role === "admin"`, which can only be
 * written via Supabase Service Role (`scripts/set_admin_role.py`). Never trust
 * `user_metadata` because end users can self-update it.
 */

type UserLike = {
  app_metadata?: Record<string, unknown> | null;
} | null | undefined;

export function isAdminUser(user: UserLike): boolean {
  if (!user || !user.app_metadata || typeof user.app_metadata !== "object") {
    return false;
  }
  const role = user.app_metadata.role;
  return typeof role === "string" && role.trim().toLowerCase() === "admin";
}
