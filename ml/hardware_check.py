"""Hardware and environment diagnostics for Cell 1 of local RTX 4060 notebooks (docs/16 §3.5)."""

from __future__ import annotations

import json
import os
import platform
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any


def _nvidia_smi_summary() -> str | None:
    try:
        out = subprocess.check_output(
            [
                "nvidia-smi",
                "--query-gpu=name,memory.total,memory.free,driver_version",
                "--format=csv,noheader",
            ],
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=5,
        ).strip()
        return out or None
    except Exception:
        return None


def collect_hardware_spec() -> dict[str, Any]:
    """Collect reproducible OS/CPU/RAM/GPU/CUDA/disk diagnostics for model_card.json."""
    spec: dict[str, Any] = {
        "os": f"{platform.system()} {platform.release()} ({platform.version()})",
        "machine": platform.machine(),
        "python": sys.version.split()[0],
        "cpu_processor": platform.processor() or "unknown",
        "cpu_logical_cores": os.cpu_count() or 1,
    }

    try:
        import psutil

        vm = psutil.virtual_memory()
        spec["ram_total_gb"] = round(vm.total / (1024**3), 2)
        spec["ram_available_gb"] = round(vm.available / (1024**3), 2)
        spec["cpu_physical_cores"] = psutil.cpu_count(logical=False) or spec["cpu_logical_cores"]
    except ImportError:
        spec["ram_total_gb"] = None
        spec["ram_available_gb"] = None

    disk = shutil.disk_usage(Path.cwd())
    spec["disk_free_gb"] = round(disk.free / (1024**3), 2)

    try:
        import torch

        spec["torch_version"] = torch.__version__
        spec["cuda_available"] = bool(torch.cuda.is_available())
        spec["cuda_version"] = torch.version.cuda
        if torch.cuda.is_available():
            props = torch.cuda.get_device_properties(0)
            free_bytes, total_bytes = torch.cuda.mem_get_info(0)
            spec["gpu_name"] = torch.cuda.get_device_name(0)
            spec["gpu_vram_total_gb"] = round(total_bytes / (1024**3), 2)
            spec["gpu_vram_free_gb"] = round(free_bytes / (1024**3), 2)
            spec["gpu_compute_capability"] = f"{props.major}.{props.minor}"
            spec["bf16_supported"] = bool(torch.cuda.is_bf16_supported())
        else:
            spec["gpu_name"] = None
            spec["bf16_supported"] = False
    except ImportError:
        spec["torch_version"] = None
        spec["cuda_available"] = False
        spec["cuda_version"] = None
        spec["gpu_name"] = None
        spec["bf16_supported"] = False

    spec["nvidia_smi"] = _nvidia_smi_summary()
    return spec


def print_hardware_report(save_path: Path | None = None) -> dict[str, Any]:
    """Print readable hardware summary for Cell 1 and optionally save JSON."""
    spec = collect_hardware_spec()
    print("=== INTERNSYNC Hardware & Environment Diagnostics ===")
    print(f"OS           : {spec['os']}")
    print(f"Python       : {spec['python']}")
    print(f"CPU          : {spec['cpu_processor']} ({spec['cpu_logical_cores']} logical cores)")
    if spec.get("ram_total_gb") is not None:
        ram_free = spec["ram_available_gb"]
        ram_total = spec["ram_total_gb"]
        print(f"RAM          : {ram_free} GB free / {ram_total} GB total")
    print(f"Disk Free    : {spec['disk_free_gb']} GB")
    print(f"PyTorch      : {spec['torch_version']} | CUDA: {spec['cuda_version']}")
    if spec.get("cuda_available"):
        print(
            f"GPU          : {spec['gpu_name']} "
            f"({spec['gpu_vram_free_gb']} GB free / {spec['gpu_vram_total_gb']} GB VRAM, "
            f"bf16={spec['bf16_supported']})"
        )
    else:
        print("GPU          : Tidak terdeteksi (mode CPU fallback)")
    if spec.get("nvidia_smi"):
        print(f"nvidia-smi   : {spec['nvidia_smi']}")

    if save_path is not None:
        save_path.parent.mkdir(parents=True, exist_ok=True)
        save_path.write_text(json.dumps(spec, indent=2) + "\n", encoding="utf-8")
    return spec


if __name__ == "__main__":
    print_hardware_report()
