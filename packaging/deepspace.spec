# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller 打包配置（Windows onedir）。

用法（在项目根目录）：
    pyinstaller --noconfirm --clean packaging/deepspace.spec
产物：dist/DeepSpace/DeepSpace.exe
"""
from pathlib import Path
from PyInstaller.utils.hooks import collect_submodules, collect_data_files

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
    excludes=[],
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
