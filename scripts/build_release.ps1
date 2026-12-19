# DeepSpace Windows 发行构建脚本
# 用法（在项目根目录）：powershell -ExecutionPolicy Bypass -File scripts\build_release.ps1
param(
  [switch]$SkipPyInstaller,
  [switch]$Installer,
  [switch]$SkipZip
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Version = (Select-String -Path pyproject.toml -Pattern '^version\s*=\s*"([^"]+)"').Matches[0].Groups[1].Value
$Python = Join-Path $Root '.venv\Scripts\python.exe'
if (!(Test-Path $Python)) { throw "找不到虚拟环境: $Python，请先运行 uv sync" }

if (!$SkipPyInstaller) {
  if (!(Test-Path '.venv\Scripts\pyinstaller.exe')) {
    uv pip install --python $Python pyinstaller
  }
  & '.venv\Scripts\pyinstaller.exe' --noconfirm --clean packaging\deepspace.spec
  if ($LASTEXITCODE -ne 0) { throw "PyInstaller 构建失败" }
}

$Dist = Join-Path $Root 'dist\DeepSpace'
if (!(Test-Path (Join-Path $Dist 'DeepSpace.exe'))) { throw "未找到 dist\DeepSpace\DeepSpace.exe" }
$Out = Join-Path $Root ("dist\DeepSpace-portable-v$Version")
if (Test-Path $Out) { Remove-Item -Recurse -Force $Out }
New-Item -ItemType Directory -Force -Path $Out | Out-Null
Copy-Item -Recurse -Force (Join-Path $Dist '*') $Out

# 运行时只读之外的大资源：词典与语音识别模型（体积较大，随包分发）
$DataOut = Join-Path $Out 'data'
New-Item -ItemType Directory -Force -Path (Join-Path $DataOut 'ecdict'), (Join-Path $DataOut 'models') | Out-Null
if (Test-Path 'data\ecdict\stardict.db') { Copy-Item -Force 'data\ecdict\stardict.db' (Join-Path $DataOut 'ecdict\stardict.db') }
$VoskModels = @(Get-ChildItem -Path 'data\models' -Directory -Filter 'vosk-model-small-*' -ErrorAction SilentlyContinue)
if ($VoskModels.Count -eq 0) { throw '未找到任何 Vosk small 模型，请先准备 data\models\vosk-model-small-*' }
foreach ($Model in $VoskModels) {
  Copy-Item -Recurse -Force $Model.FullName (Join-Path $DataOut 'models\')
}
Write-Host ("已随包分发语音模型: " + (($VoskModels | ForEach-Object { $_.Name }) -join ', '))
Copy-Item -Force README.md $Out -ErrorAction SilentlyContinue
Copy-Item -Force docs\发行与迁移.md $Out -ErrorAction SilentlyContinue

if (!$SkipZip) {
  $Zip = Join-Path $Root ("release\DeepSpace-portable-v$Version-win64.zip")
  New-Item -ItemType Directory -Force -Path (Split-Path $Zip) | Out-Null
  if (Test-Path $Zip) { Remove-Item -Force $Zip }
  Compress-Archive -Path (Join-Path $Out '*') -DestinationPath $Zip -CompressionLevel Optimal
  Write-Host "便携版已生成: $Zip"
} else {
  Write-Host "已跳过压缩: $Out"
}

if ($Installer) {
  $Iscc = Get-Command iscc.exe -ErrorAction SilentlyContinue
  if (!$Iscc) {
    $cands = @(
      "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
      'C:\Program Files (x86)\Inno Setup 6\ISCC.exe',
      'C:\Program Files\Inno Setup 6\ISCC.exe'
    )
    foreach ($cand in $cands) {
      if (Test-Path -LiteralPath $cand) { $Iscc = $cand; break }
    }
    if (!$Iscc) { throw '未找到 Inno Setup 6 (ISCC.exe)，请先安装后重试' }
  }
  $IsccPath = if ($Iscc -is [string]) { $Iscc } else { $Iscc.Source }
  & $IsccPath packaging\installer.iss
  if ($LASTEXITCODE -ne 0) { throw 'Inno Setup 编译失败' }
  Write-Host "安装程序已生成: release\DeepSpace-Setup-$Version.exe"
}
