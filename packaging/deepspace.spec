# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller 打包配置（Windows onedir）。

用法（在项目根目录）：
    pyinstaller --noconfirm --clean packaging/deepspace.spec
产物：dist/DeepSpace/DeepSpace.exe
"""
from pathlib import Path
from PyInstaller.utils.hooks import collect_submodules, collect_data_files
import pythonnet

ROOT = Path(SPECPATH).resolve().parent.parent if Path(SPECPATH).resolve().name != "packaging" else Path(SPECPATH).resolve().parent

datas = [
    (str(ROOT / "web"), "web"),
    (str(ROOT / "migrations"), "migrations"),
    (str(ROOT / "seed_data"), "seed_data"),
    # 离线快档语音运行时：Supertonic 模型 + 随包 vendored 的 sherpa-onnx
    # 由 app/infra/tts_neural.py 在运行时加入 sys.path，不依赖用户环境 pip 安装。
    (str(ROOT / "resources" / "tts"), "resources/tts"),
    # 口语复盘：三种本地声学听辨模型（英/法/德/西共享音素模型、日语假名、韩语字母）
    # + 运行时 vendor + 许可文本。app/infra/pronunciation.py 运行时自行加入 vendor 路径。
    (str(ROOT / "resources" / "pronunciation"), "resources/pronunciation"),
]
try:
    datas += collect_data_files("sounddevice")
    datas += collect_data_files("webview")
except Exception:
    pass

# pythonnet 的 Windows .NET Framework 运行时不仅需要 Python.Runtime.dll，
# 还需要同目录下的依赖清单文件用于 .NET 程序集解析。PyInstaller 默认只收集
# DLL；漏掉这些运行数据时，安装版在导入 winforms / clr 时会报
# "Failed to resolve Python.Runtime.Loader.Initialize"。
_pythonnet_runtime = Path(pythonnet.__file__).resolve().parent / "runtime"
for _runtime_name in (
    "Python.Runtime.deps.json",
    "Python.Runtime.pdb",
    "Python.Runtime.xml",
):
    _runtime_file = _pythonnet_runtime / _runtime_name
    if _runtime_file.is_file():
        datas.append((str(_runtime_file), "pythonnet/runtime"))

hiddenimports = []
for pkg in ("app", "uvicorn", "webview", "vosk"):
    try:
        hiddenimports += collect_submodules(pkg)
    except Exception:
        pass
hiddenimports += [
    "uvicorn.logging",
    "uvicorn.loops.auto",
    "uvicorn.protocols.http.auto",
    "uvicorn.protocols.websockets.auto",
    "uvicorn.lifespan.on",
    "webview.platforms.edgechromium",
    "webview.platforms.winforms",
]

a = Analysis(
    [str(ROOT / "desktop.py")],
    pathex=[str(ROOT)],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    # 这些是开发环境里已安装、但桌面端运行时从不导入的大型 ML 包。
    # 它们会被 PyInstaller 的间接分析带进 _internal（实测多出约 440 MiB），
    # 把 1.0.2 安装包推过 GitHub Release 单附件 2 GiB 上限。
    # 口语听辨与语音合成走随包 vendor 的 onnxruntime / sherpa-onnx，不依赖它们。
    excludes=[
        "torch",
        "transformers",
        "huggingface_hub",
        "hf_xet",
        "safetensors",
        "tokenizers",
        "onnxscript",
    ],
    noarchive=False,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="DeepSpace",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=False,
    disable_windowed_traceback=False,
    icon=str(ROOT / "assets" / "favicon.ico"),
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=True,
    upx_exclude=[],
    name="DeepSpace",
)
