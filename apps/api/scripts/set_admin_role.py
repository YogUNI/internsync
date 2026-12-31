"""Server-only CLI for granting or revoking internal INTERNSYNC admin role (ADR 0019).

Usage (from `apps/api/`):
  uv run python scripts/set_admin_role.py --email nama@contoh.id --grant
  uv run python scripts/set_admin_role.py --email nama@contoh.id --revoke
  uv run python scripts/set_admin_role.py --list
"""

from __future__ import annotations

import argparse
import asyncio
import pathlib
import sys
import uuid
from typing import Any

_API_ROOT = str(pathlib.Path(__file__).resolve().parents[1])
if _API_ROOT not in sys.path:
    sys.path.insert(0, _API_ROOT)

from app.config import get_settings  # noqa: E402
from app.db import SupabaseAdmin  # noqa: E402


async def _find_user_by_email(admin: SupabaseAdmin, target_email: str) -> dict[str, Any] | None:
    wanted = target_email.strip().lower()
    page = 1
    while page <= 25:
        users = await admin.list_auth_users(page=page, per_page=200)
        if not users:
            return None
        for user in users:
            if str(user.get("email") or "").strip().lower() == wanted:
                return user
        if len(users) < 200:
            return None
        page += 1
    return None


async def _list_admins(admin: SupabaseAdmin) -> list[str]:
    admins: list[str] = []
    page = 1
    while page <= 25:
        users = await admin.list_auth_users(page=page, per_page=200)
        if not users:
            break
        for user in users:
            meta = user.get("app_metadata")
            if isinstance(meta, dict) and meta.get("role") == "admin":
                email = str(user.get("email") or "(tanpa email)")
                admins.append(email)
        if len(users) < 200:
            break
        page += 1
    return admins


async def _run(args: argparse.Namespace) -> int:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_service_role_key:
        print("ERROR: SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib tersedia.", file=sys.stderr)
        return 1

    admin = SupabaseAdmin(settings)
    try:
        if args.list:
            admins = await _list_admins(admin)
            if not admins:
                print("Belum ada akun dengan app_metadata.role = 'admin'.")
            else:
                print(f"Daftar admin tim INTERNSYNC ({len(admins)}):")
                for email in admins:
                    print(f"  - {email}")
            return 0

        if not args.email:
            print("ERROR: --email wajib diisi untuk --grant atau --revoke.", file=sys.stderr)
            return 2

        user = await _find_user_by_email(admin, args.email)
        if user is None:
            print(f"ERROR: Akun dengan email '{args.email}' tidak ditemukan.", file=sys.stderr)
            return 1

        user_id = uuid.UUID(str(user["id"]))
        existing_meta = (
            dict(user["app_metadata"]) if isinstance(user.get("app_metadata"), dict) else {}
        )

        if args.grant:
            existing_meta["role"] = "admin"
            await admin.update_auth_user_app_metadata(user_id, existing_meta)
            await admin.record_audit(
                user_id=None,
                action="admin.role.grant",
                meta={"target_role": "admin"},
            )
            print(f"OK: Hak admin tim diberikan ke '{args.email}'.")
            print("Catatan: keluar & masuk ulang di browser agar token JWT memuat peran baru.")
            return 0

        if args.revoke:
            # GoTrue PUT /admin/users merges app_metadata via JSONB concat;
            # setting role=None explicitly overwrites an existing "admin" value.
            existing_meta["role"] = None
            await admin.update_auth_user_app_metadata(user_id, existing_meta)
            await admin.record_audit(
                user_id=None,
                action="admin.role.revoke",
                meta={"target_role": "admin"},
            )
            print(f"OK: Hak admin tim dicabut dari '{args.email}'.")
            return 0

        print("ERROR: Pilih salah satu --grant, --revoke, atau --list.", file=sys.stderr)
        return 2
    finally:
        await admin.aclose()


def main() -> int:
    parser = argparse.ArgumentParser(description="Kelola peran admin tim INTERNSYNC (ADR 0019).")
    parser.add_argument("--email", help="Email akun Supabase Auth anggota tim")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--grant", action="store_true", help="Tetapkan app_metadata.role = 'admin'")
    group.add_argument("--revoke", action="store_true", help="Cabut app_metadata.role")
    group.add_argument("--list", action="store_true", help="Tampilkan daftar admin aktif")
    return asyncio.run(_run(parser.parse_args()))


if __name__ == "__main__":
    raise SystemExit(main())
