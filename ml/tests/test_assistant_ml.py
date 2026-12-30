"""Unit tests for Batch F2 ML training pipelines, hardware diagnostics, and RTX 4060 notebooks."""

from __future__ import annotations

import ast
import json
import sys
from pathlib import Path

import pytest

_ML_DIR = Path(__file__).resolve().parents[1]
_REPO_ROOT = _ML_DIR.parent
if str(_ML_DIR) not in sys.path:
    sys.path.insert(0, str(_ML_DIR))

from assistant.build_slang_lexicon import compile_safe_slang_lexicon  # noqa: E402
from assistant.expand_corpus_v2 import (  # noqa: E402
    _CAREER_EXCLUSION_RE,
    _clean_indonlu_text,
)
from assistant.prepare_assistant_data import (  # noqa: E402
    augment_train_only,
    load_extra_slang_lexicon,
    prepare_assistant_splits,
    validate_no_leakage,
)
from hardware_check import collect_hardware_spec, print_hardware_report  # noqa: E402
from train_ner import build_arg_parser  # noqa: E402


def _make_record(
    rec_id: str,
    split: str,
    group_id: str,
    author_id: str,
    text: str,
    intent: str = "update_profile",
) -> dict[str, object]:
    return {
        "id": rec_id,
        "split": split,
        "template_group_id": group_id,
        "author_id": author_id,
        "text": text,
        "intent": intent,
        "expected_slots": {},
    }


def test_validate_no_leakage_rejects_group_text_and_test_author_overlap() -> None:
    clean = [
        _make_record("1", "train", "g-1", "a-1", "ubah ipk aku jadi 3,75"),
        _make_record("2", "val", "g-2", "a-2", "semester aku sekarang 6"),
        _make_record("3", "test", "g-3", "a-3", "tambahin skill react sama sql"),
    ]
    validate_no_leakage(clean)

    group_leak = [
        *clean,
        _make_record("4", "test", "g-1", "a-4", "ganti ipk jadi 3,80"),
    ]
    with pytest.raises(ValueError, match="template_group_id"):
        validate_no_leakage(group_leak)

    text_leak = [
        *clean,
        _make_record("5", "val", "g-5", "a-5", "  UBAH IPK AKU JADI 3,75 "),
    ]
    with pytest.raises(ValueError, match="teks identik"):
        validate_no_leakage(text_leak)

    author_leak = [
        *clean,
        _make_record("6", "test", "g-6", "a-1", "buka halaman papan dong"),
    ]
    with pytest.raises(ValueError, match="author_id"):
        validate_no_leakage(author_leak)


def test_augment_train_only_avoids_forbidden_and_preserves_urls() -> None:
    train = [
        _make_record("1", "train", "g-1", "a-1", "tolong pindahkan lowongan ini ke dilamar"),
        _make_record(
            "2",
            "train",
            "g-2",
            "a-1",
            "bedah tautan https://karir.example.com/magang-frontend dong",
            intent="extract_posting",
        ),
    ]
    forbidden = {"tlg pindahin loker ini ke dilamar"}
    out = augment_train_only(train, forbidden_texts=forbidden, multiplier=2, seed=42)

    assert len(out) >= len(train)
    # URL record must never be mutated
    assert not any(str(r["id"]).startswith("2-aug") for r in out)
    for row in out:
        folded = " ".join(str(row["text"]).strip().lower().split())
        assert folded not in forbidden


def test_load_extra_slang_lexicon_parses_csv(tmp_path: Path) -> None:
    csv_file = tmp_path / "slang.csv"
    csv_file.write_text(
        "slang,formal\ngw,aku\ngue,aku\nmulti word,tidak boleh\n",
        encoding="utf-8",
    )
    lex = load_extra_slang_lexicon(csv_file)
    assert lex["aku"] == ["gw", "gue"]
    assert "tidak boleh" not in lex


def test_prepare_assistant_splits_runs_cleanly_on_official_corpus(tmp_path: Path) -> None:
    corpus = _REPO_ROOT / "eval" / "golden" / "assistant_corpus.jsonl"
    manifest = prepare_assistant_splits(
        corpus_path=corpus,
        out_dir=tmp_path / "assistant_data",
        augment_multiplier=1,
        seed=42,
    )
    assert manifest["counts"]["train_raw"] >= 1000
    assert manifest["counts"]["train_total"] > manifest["counts"]["train_raw"]
    assert manifest["counts"]["val"] >= 150
    assert manifest["counts"]["test"] >= 150
    total = (
        manifest["counts"]["train_raw"]
        + manifest["counts"]["val"]
        + manifest["counts"]["test"]
    )
    assert total >= 1500
    assert len(manifest["test_intent_distribution"]) == 14
    assert (tmp_path / "assistant_data" / "dataset_manifest.json").is_file()


def test_compile_safe_slang_lexicon_blocks_protected_domain_tokens(tmp_path: Path) -> None:
    raw_dir = tmp_path / "raw"
    raw_dir.mkdir()
    (raw_dir / "colloquial-indonesian-lexicon.csv").write_text(
        "slang,formal\n"
        "si,sih\n"
        "ti,tidak\n"
        "go,pergi\n"
        "hr,hari\n"
        "ats,atas\n"
        "it,itu\n"
        "cv,cewek\n"
        "sql,sekali\n"
        "react,reaksi\n"
        "mager,malas\n"
        "kepo,penasaran\n",
        encoding="utf-8",
    )
    (raw_dir / "indocollex_full.csv").write_text(
        "no,transformed,original-for,transformation\n"
        "1,ml,malam,disemvoweling\n"
        "2,baper,terbawa,affixation\n",
        encoding="utf-8",
    )
    (raw_dir / "indocollex_dict.tsv").write_text(
        "informal\tformal\n"
        "nda\ttidak\n"
        "gabut\tbosan\n",
        encoding="utf-8",
    )
    out_csv = tmp_path / "compiled.csv"
    stats_json = tmp_path / "stats.json"
    stats = compile_safe_slang_lexicon(
        data_raw_dir=raw_dir,
        out_csv=out_csv,
        stats_json=stats_json,
    )
    assert out_csv.is_file()
    assert stats_json.is_file()
    compiled_text = out_csv.read_text(encoding="utf-8")
    compiled_keys = {
        line.split(",")[0]
        for line in compiled_text.splitlines()[1:]
        if line.strip()
    }
    # Safe everyday slang accepted
    assert {"mager", "kepo", "baper", "gabut"}.issubset(compiled_keys)
    # Zero protected domain tokens ever slip through
    for forbidden in ("si", "ti", "go", "hr", "ats", "it", "cv", "sql", "react", "ml", "nda"):
        assert forbidden not in compiled_keys
    assert stats["blocked_domain_tokens_count"] >= 8


def test_expand_corpus_filters_career_keywords_from_indonlu() -> None:
    cleaned = _clean_indonlu_text("[USERNAME] makan bakso enak banget @teman https://t.co/abc")
    assert cleaned == "makan bakso enak banget"
    assert not _CAREER_EXCLUSION_RE.search(cleaned)

    for career_sent in (
        "besok ada interview hrd di kantor baru",
        "lagi pusing ngerjain skripsi sama persiapan magang",
        "ipk semester ini turun drastis",
    ):
        assert _CAREER_EXCLUSION_RE.search(career_sent)


def test_train_indobert_joint_benchmarks_real_onnx_int8_cpu() -> None:
    src = (_ML_DIR / "assistant" / "train_indobert_joint.py").read_text(encoding="utf-8")
    assert "load_assistant_onnx_router" in src
    assert "onnxruntime_int8_cpu" in src
    assert 'onnx_dir / "model_card.json"' in src


def test_hardware_check_returns_reproducible_schema(tmp_path: Path) -> None:
    save_file = tmp_path / "hw.json"
    spec = print_hardware_report(save_path=save_file)
    for key in ("os", "python", "cpu_logical_cores", "disk_free_gb", "cuda_available"):
        assert key in spec
    assert save_file.is_file()
    loaded = json.loads(save_file.read_text(encoding="utf-8"))
    assert loaded["python"] == collect_hardware_spec()["python"]


def test_train_ner_cli_defaults_follow_rtx4060_anti_overfit_rules() -> None:
    args = build_arg_parser().parse_args(["--data-dir", "d", "--out-dir", "o"])
    assert args.epochs == 25
    assert 3 <= args.patience <= 4
    assert args.metric_for_best == "eval_loss"
    assert args.label_smoothing == pytest.approx(0.05)
    assert args.weight_decay == pytest.approx(0.03)
    assert args.seeds == [42, 1337, 2026]
    assert args.num_workers == 0
    assert args.grad_accum == 2
    assert args.no_bf16 is False


def test_training_scripts_enforce_compact_disk_checkpoints() -> None:
    for rel in ("train_ner.py", "assistant/train_indobert_joint.py"):
        src = (_ML_DIR / rel).read_text(encoding="utf-8")
        assert "save_only_model=True" in src
        assert "save_total_limit=1" in src


@pytest.mark.parametrize(
    "nb_name,is_training",
    [
        ("01_train_ner_indobert_rtx4060.ipynb", True),
        ("02_train_assistant_nlp_rtx4060.ipynb", True),
        ("03_eval_poster_cv_ocr.ipynb", False),
    ],
)
def test_rtx4060_notebooks_are_valid_python_and_follow_3_rules(
    nb_name: str, is_training: bool
) -> None:
    nb_path = _ML_DIR / nb_name
    assert nb_path.is_file(), f"Notebook hilang: {nb_path}"
    nb = json.loads(nb_path.read_text(encoding="utf-8"))
    assert nb["nbformat"] == 4

    code_cells = [c for c in nb["cells"] if c.get("cell_type") == "code"]
    assert len(code_cells) >= 4

    # Every code cell must be valid Python syntax
    joined_code = ""
    for idx, cell in enumerate(code_cells):
        src = "".join(cell.get("source", []))
        ast.parse(src, filename=f"{nb_name}#cell{idx}")
        joined_code += "\n" + src

    # Rule 1: Cell 1 runs hardware diagnostics
    cell1_src = "".join(code_cells[0].get("source", []))
    assert "print_hardware_report" in cell1_src

    if is_training:
        # Rule 2: max_epochs=25, patience=3..4, num_workers=0, 3 seeds 42/1337/2026
        assert "MAX_EPOCHS = 25" in joined_code
        assert (
            "EARLY_STOPPING_PATIENCE = 3" in joined_code
            or "EARLY_STOPPING_PATIENCE = 4" in joined_code
        )
        assert "DATALOADER_NUM_WORKERS = 0" in joined_code
        for seed_str in ("42", "1337", "2026"):
            assert seed_str in joined_code
        if nb_name == "01_train_ner_indobert_rtx4060.ipynb":
            assert "train_ner_main(" in joined_code
