"""Account data export for `GET /v1/me/export` (docs/10 6.3, docs/05 §4)."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from app.db import SupabaseAdmin
from app.errors import ProblemError

EXPORT_SCHEMA_VERSION = 1
EXPORT_PAGE_SIZE = 1000
EXPORT_MAX_PAGES = 50

# Operational tables without personal data (`llm_usage`, `audit_logs`, `feedback`)
# are intentionally left out of the archive.
TABLES: tuple[tuple[str, str, str], ...] = (
    (
        "profile",
        "profiles",
        "display_name,university_name,program_name,semester,final_year,gpa,interests,skills,"
        "documents_owned,experiences,created_at,updated_at",
    ),
    ("consents", "consents", "purpose,policy_version,granted,created_at"),
    (
        "postings",
        "postings",
        "id,title,company,job_type,requirements,deadline,source_text,archived,confirmed_at",
    ),
    (
        "extractions",
        "extractions",
        "id,doc_kind,source_type,status,result,pipeline_version,created_at",
    ),
    (
        "extraction_corrections",
        "extraction_corrections",
        "extraction_id,field,old_value,new_value,created_at",
    ),
    (
        "eligibility_runs",
        "eligibility_runs",
        "id,posting_id,profile_snapshot,result,engine_version,created_at",
    ),
    ("applications", "applications", "id,posting_id,status,notes,deadline,created_at,updated_at"),
    (
        "tasks",
        "tasks",
        "id,application_id,title,description,due_date,status,source,template_key,sort_order,"
        "created_at",
    ),
    ("reminders", "reminders", "application_id,kind,send_on,sent_at,error"),
    (
        "practice_sessions",
        "practice_sessions",
        "id,posting_id,scenario,style,started_at,ended_at,summary",
    ),
    ("practice_turns", "practice_turns", "session_id,turn_index,role,text,metrics,created_at"),
    (
        "portfolios",
        "portfolios",
        "id,slug,template_id,accent_theme,is_published,display_name,headline,bio,location,"
        "availability_label,avatar_data_url,education,skills,experiences,projects,public_contacts,"
        "privacy_flags,layout_config,custom_blocks,created_at,updated_at",
    ),
)

ORDER_BY: dict[str, str] = {
    "profiles": "updated_at.asc",
    "postings": "confirmed_at.asc",
    "reminders": "send_on.asc",
    "tasks": "sort_order.asc",
    "practice_sessions": "started_at.asc",
    "applications": "created_at.asc",
}


@dataclass
class ExportService:
    admin: SupabaseAdmin | None

    async def build(self, *, user_id: uuid.UUID, email: str) -> dict[str, Any]:
        if self.admin is None:
            raise ProblemError(
                503,
                "internal_error",
                "Service unavailable",
                "Penyimpanan belum siap untuk mengekspor data.",
            )

        payload: dict[str, Any] = {
            "schema_version": EXPORT_SCHEMA_VERSION,
            "exported_at": datetime.now(UTC).isoformat(),
            "account": {"user_id": str(user_id), "email": email},
            "data": {},
        }

        data: dict[str, Any] = {}
        for key, table, columns in TABLES:
            is_profile = key == "profile"
            if is_profile:
                rows = await self.admin.select(
                    table,
                    params={
                        "select": columns,
                        "user_id": f"eq.{user_id}",
                        "order": ORDER_BY.get(table, "created_at.asc"),
                    },
                    limit=1,
                )
                data[key] = rows[0] if rows else None
                continue

            collected: list[dict[str, Any]] = []
            for page in range(EXPORT_MAX_PAGES):
                offset = page * EXPORT_PAGE_SIZE
                batch = await self.admin.select(
                    table,
                    params={
                        "select": columns,
                        "user_id": f"eq.{user_id}",
                        "order": ORDER_BY.get(table, "created_at.asc"),
                        "offset": str(offset),
                    },
                    limit=EXPORT_PAGE_SIZE,
                )
                collected.extend(batch)
                if len(batch) < EXPORT_PAGE_SIZE:
                    break
            data[key] = collected
        payload["data"] = data
        return payload

    @staticmethod
    def filename(now: datetime | None = None) -> str:
        stamp = (now or datetime.now(UTC)).date().isoformat()
        return f"internsync-export-{stamp}.json"