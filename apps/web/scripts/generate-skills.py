"""Generate web-side skill/major suggestions from schema/skills_taxonomy.yaml.

Run with the AI package environment (PyYAML lives there):

    cd packages/ai && uv run python ../../apps/web/scripts/generate-skills.py
"""

import json
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / "schema" / "skills_taxonomy.yaml"
TARGET = ROOT / "apps" / "web" / "lib" / "data" / "skills.json"


def main() -> None:
    data = yaml.safe_load(SOURCE.read_text(encoding="utf-8"))
    payload = {
        "version": data["version"],
        "skills": [
            {
                "key": item["key"],
                "aliases": item.get("aliases", []),
                "category": item["category"],
            }
            for item in data["skills"]
        ],
        "majors": [
            {
                "key": item["key"],
                "aliases": item.get("aliases", []),
                "group": item["group"],
            }
            for item in data["majors"]
        ],
    }
    TARGET.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(
        f"wrote {TARGET.relative_to(ROOT)} "
        f"({len(payload['skills'])} skills, {len(payload['majors'])} majors)"
    )


if __name__ == "__main__":
    main()