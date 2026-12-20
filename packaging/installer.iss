; DeepSpace Windows 安装程序（Inno Setup 6）
; 先运行 scripts\build_release.ps1 生成 dist\DeepSpace-portable，再用 ISCC 编译本文件。
#define MyAppName "DeepSpace"
#define MyAppVersion "1.0.3"
#define MyAppPublisher "DeepSpace"
#define MyAppExeName "DeepSpace.exe"

[Setup]
AppId={{DEEPSPACE-5E5C-4F7B-9A5D-3E1C2B7A9F10}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
VersionInfoVersion={#MyAppVersion}.0
VersionInfoProductVersion={#MyAppVersion}
VersionInfoProductName={#MyAppName}
VersionInfoDescription=DeepSpace 学习空间安装程序
AppPublisher={#MyAppPublisher}
DefaultDirName={localappdata}\Programs\{#MyAppName}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=..\release
OutputBaseFilename=DeepSpace-Setup-{#MyAppVersion}
SetupIconFile=..\assets\favicon.ico
; 单文件需控制在 GitHub 的 2 GiB 附件上限内。
; lzma2/ultra64 压缩率更高但耗时过长；正常压缩在保持体积低于上限的同时显著缩短发版时间。
Compression=lzma2/normal
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayIcon={app}\{#MyAppExeName}

[Languages]
Name: "chinesesimplified"; MessagesFile: "compiler:Languages\ChineseSimplified.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "创建桌面快捷方式"; GroupDescription: "附加任务："; Flags: unchecked

[Files]
; build_release.ps1 会生成去重后的 -slim 暂存目录供安装程序专用。
Source: "..\dist\DeepSpace-portable-v{#MyAppVersion}-slim\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "启动 {#MyAppName}"; Flags: nowait postinstall skipifsilent
