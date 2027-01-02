"""Supabase access for the API: service-role table CRUD and per-user clients."""

from __future__ import annotations

import uuid
from typing import Any

import httpx

from app.config import Settings


class SupabaseError(RuntimeError):
    pass


class SupabaseAdmin:
    """Service-role REST client. Never exposes rows to the browser (docs/08 §3)."""

    def __init__(self, settings: Settings) -> None:
        self._url = settings.supabase_url.rstrip("/")
        self._key = settings.supabase_service_role_key
        self._client = httpx.AsyncClient(
            base_url=f"{self._url}/rest/v1",
            headers={
                "apikey": self._key,
                "Authorization": f"Bearer {self._key}",
                "Content-Type": "application/json",
            },
            timeout=20,
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    async def insert(self, table: str, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        response = await self._client.post(
            f"/{table}", json=rows, headers={"Prefer": "return=representation"}
        )
        if response.status_code >= 400:
            raise SupabaseError(f"{table} insert gagal: {response.status_code}")
        return list(response.json())

    async def select(
        self,
        table: str,
        *,
        params: dict[str, str],
        limit: int | None = None,
    ) -> list[dict[str, Any]]:
        query = dict(params)
        query["select"] = query.get("select", "*")
        if limit is not None:
            query["limit"] = str(limit)
        response = await self._client.get(f"/{table}", params=query)
        if response.status_code >= 400:
            raise SupabaseError(f"{table} select gagal: {response.status_code}")
        return list(response.json())

    async def select_one(
        self, table: str, *, params: dict[str, str]
    ) -> dict[str, Any] | None:
        rows = await self.select(table, params=params, limit=1)
        return rows[0] if rows else None

    async def rpc(self, fn: str, params: dict[str, Any]) -> Any:
        """Call a Postgres function; raises `SupabaseError` with the DB message."""
        response = await self._client.post(f"/rpc/{fn}", json=params)
        if response.status_code >= 400:
            try:
                body = response.json()
            except ValueError:
                body = {}
            message = str(body.get("message") or f"rpc {fn} gagal: {response.status_code}")
            raise SupabaseError(message)
        if response.status_code == 204 or not response.content:
            return None
        return response.json()

    async def upsert(
        self,
        table: str,
        rows: list[dict[str, Any]],
        *,
        on_conflict: str,
    ) -> list[dict[str, Any]]:
        """Insert or merge on a unique key (`on_conflict=a,b`)."""
        response = await self._client.post(
            f"/{table}",
            params={"on_conflict": on_conflict},
            json=rows,
            headers={"Prefer": "resolution=merge-duplicates,return=representation"},
        )
        if response.status_code >= 400:
            raise SupabaseError(f"{table} upsert gagal: {response.status_code}")
        return list(response.json())

    async def update(
        self, table: str, *, params: dict[str, str], values: dict[str, Any]
    ) -> list[dict[str, Any]]:
        response = await self._client.patch(
            f"/{table}",
            params=params,
            json=values,
            headers={"Prefer": "return=representation"},
        )
        if response.status_code >= 400:
            raise SupabaseError(f"{table} update gagal: {response.status_code}")
        return list(response.json())

    async def delete(self, table: str, *, params: dict[str, str]) -> None:
        response = await self._client.delete(f"/{table}", params=params)
        if response.status_code >= 400:
            raise SupabaseError(f"{table} delete gagal: {response.status_code}")

    async def delete_auth_user(self, user_id: uuid.UUID) -> None:
        """Hard-delete a GoTrue user; FK cascades remove every owned row."""
        response = await self._client.delete(f"{self._url}/auth/v1/admin/users/{user_id}")
        if response.status_code == 404:
            return
        if response.status_code >= 400:
            raise SupabaseError(f"hapus akun gagal: {response.status_code}")

    async def auth_user(self, user_id: uuid.UUID) -> dict[str, Any] | None:
        """GoTrue admin lookup; the only way to read an email address server-side."""
        response = await self._client.get(f"{self._url}/auth/v1/admin/users/{user_id}")
        if response.status_code == 404:
            return None
        if response.status_code >= 400:
            raise SupabaseError(f"auth user gagal: {response.status_code}")
        body: Any = response.json()
        return dict(body) if isinstance(body, dict) else None

    async def list_auth_users(
        self, *, page: int = 1, per_page: int = 200
    ) -> list[dict[str, Any]]:
        """GoTrue admin user list (CLI-only for setting internal team admin role)."""
        response = await self._client.get(
            f"{self._url}/auth/v1/admin/users",
            params={"page": str(page), "per_page": str(per_page)},
        )
        if response.status_code >= 400:
            raise SupabaseError(f"daftar auth user gagal: {response.status_code}")
        body: Any = response.json()
        if isinstance(body, dict) and isinstance(body.get("users"), list):
            return [dict(item) for item in body["users"] if isinstance(item, dict)]
        if isinstance(body, list):
            return [dict(item) for item in body if isinstance(item, dict)]
        return []

    async def update_auth_user_app_metadata(
        self, user_id: uuid.UUID, app_metadata: dict[str, Any]
    ) -> dict[str, Any]:
        """Update server-only app_metadata via GoTrue Admin API (ADR 0019)."""
        response = await self._client.put(
            f"{self._url}/auth/v1/admin/users/{user_id}",
            json={"app_metadata": app_metadata},
        )
        if response.status_code >= 400:
            raise SupabaseError(f"ubah app_metadata gagal: {response.status_code}")
        body: Any = response.json()
        return dict(body) if isinstance(body, dict) else {}

    async def delete_storage_objects(self, bucket: str, paths: list[str]) -> int:
        """Delete objects via Supabase Storage API (direct SQL delete is blocked)."""
        if not paths:
            return 0
        response = await self._client.request(
            "DELETE",
            f"{self._url}/storage/v1/object/{bucket}",
            json={"prefixes": paths},
        )
        if response.status_code >= 400:
            raise SupabaseError(f"hapus objek storage {bucket} gagal: {response.status_code}")
        return len(paths)

    async def delete_user_posters(self, user_id: uuid.UUID) -> int:
        """Best-effort removal of any poster uploads under `posters/<user_id>/`."""
        try:
            response = await self._client.post(
                f"{self._url}/storage/v1/object/list/posters",
                json={"prefix": f"{user_id}/", "limit": 100},
            )
            if response.status_code >= 400:
                return 0
            items = response.json()
            if not isinstance(items, list):
                return 0
            paths = [
                f"{user_id}/{item['name']}"
                for item in items
                if isinstance(item, dict) and item.get("name")
            ]
            return await self.delete_storage_objects("posters", paths)
        except Exception:
            return 0

    async def record_audit(
        self,
        *,
        user_id: uuid.UUID | None,
        action: str,
        meta: dict[str, Any] | None = None,
    ) -> None:
        """Best-effort write to audit_logs for sensitive account/retention actions (no PII)."""
        try:
            await self.insert(
                "audit_logs",
                [
                    {
                        "user_id": str(user_id) if user_id is not None else None,
                        "action": action,
                        "meta": meta or {},
                    }
                ],
            )
        except Exception:
            return


def uuid_or_none(value: Any) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError):
        return None