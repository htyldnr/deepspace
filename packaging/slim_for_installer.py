"""Build the slim staging tree used by the single-file Windows installer.

The full portable staging tree is left untouched. The slim copy is a hard-link
clone with only verified redundant copies removed, so no large file is copied
twice on the build drive.

Usage:
    python packaging/slim_for_installer.py <full-staging-dir> <slim-staging-dir>
"""
from __future__ import annotations

import argparse
import os
import shutil
from pathlib import Path


def tree_size(path: Path) -> int:
    return sum(p.stat().st_size for p in path.rglob("*") if p.is_file())


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("target", type=Path)
    args = parser.parse_args()

    src = args.source.resolve()
    dst = args.target.resolve()
    if not (src / "DeepSpace.exe").is_file():
        raise SystemExit(f"Not a DeepSpace staging directory: {src}")
    if dst == src or src in dst.parents or dst in src.parents:
        raise SystemExit("Source and target must be separate, non-nested directories")
    internal = src / "_internal"
    vendor = internal / "resources" / "pronunciation" / "vendor"

    # Keep the original tree intact: hard links only share read-only payload.
    if dst.exists():
        shutil.rmtree(dst)
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(src, dst, copy_function=os.link)

    removed: list[tuple[str, int]] = []

    # pronunciation.py puts ``vendor`` first on sys.path. Its full Sudachi
    # package (with __init__.py) and full ONNX Runtime package are authoritative;
    # _internal carries only redundant data/native binaries for these two names.
    # Only prune a duplicate when the vendor copy is demonstrably complete.
    prune_rules = (
        (
            "_internal/sudachidict_core",
            vendor / "sudachidict_core" / "__init__.py",
            vendor / "sudachidict_core" / "resources" / "system.dic",
        ),
        (
            "_internal/onnxruntime",
            vendor / "onnxruntime" / "__init__.py",
            vendor / "onnxruntime" / "capi" / "onnxruntime_pybind11_state.pyd",
        ),
    )
    for rel, vendor_init, vendor_asset in prune_rules:
        root_copy = dst / rel
        if not root_copy.is_dir():
            continue
        if not (vendor_init.is_file() and vendor_asset.is_file()):
            print(f"keep {rel}: complete vendor copy not found")
            continue
        size = tree_size(root_copy)
        shutil.rmtree(root_copy)
        removed.append((rel, size))

    # 开发环境里装有 PyTorch / Transformers 等 ML 包，PyInstaller 会把这些
    # 与桌面端无关的依赖一并收进 _internal。运行时代码从不导入它们，直接
    # 移除整包，避免安装包超过 GitHub Release 单附件 2 GiB 上限。
    unused_ml_dirs = (
        "torch",
        "transformers",
        "huggingface_hub",
        "hf_xet",
        "safetensors",
        "tokenizers",
        "onnxscript",
    )
    for name in unused_ml_dirs:
        root_copy = dst / "_internal" / name
        if not root_copy.is_dir():
            continue
        size = tree_size(root_copy)
        shutil.rmtree(root_copy)
        removed.append((f"_internal/{name}", size))
    for pattern in (
        "torch-*.dist-info",
        "transformers-*.dist-info",
        "huggingface_hub-*.dist-info",
        "hf_xet-*.dist-info",
        "safetensors-*.dist-info",
        "tokenizers-*.dist-info",
        "onnxscript-*.dist-info",
    ):
        for info_dir in (dst / "_internal").glob(pattern):
            if info_dir.is_dir():
                size = tree_size(info_dir)
                shutil.rmtree(info_dir)
                removed.append((f"_internal/{info_dir.name}", size))

    # Bytecode caches are regenerated on demand and are never runtime assets.
    for cache in list(dst.rglob("__pycache__")):
        if cache.is_dir():
            removed.append(("__pycache__", tree_size(cache)))
            shutil.rmtree(cache)
    pyc_bytes = 0
    for pyc in list(dst.rglob("*.pyc")):
        if pyc.is_file() and not pyc.is_symlink():
            pyc_bytes += pyc.stat().st_size
            pyc.unlink()
    if pyc_bytes:
        removed.append(("*.pyc", pyc_bytes))

    for label, size in removed:
        print(f"removed {size / 2**20:8.1f} MiB  {label}")
    total = sum(size for _, size in removed)
    print(
        f"raw before={tree_size(src) / 2**20:.1f} MiB "
        f"after={tree_size(dst) / 2**20:.1f} MiB "
        f"saved={total / 2**20:.1f} MiB"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
