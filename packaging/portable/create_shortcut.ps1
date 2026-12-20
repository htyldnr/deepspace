$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$exe = Join-Path $root 'DeepSpace.exe'

if (-not (Test-Path -LiteralPath $exe)) {
    Write-Error 'DeepSpace.exe was not found. Extract the whole ZIP package first.'
    exit 1
}

$shell = New-Object -ComObject WScript.Shell
$targets = @(
    @{ Dir = [Environment]::GetFolderPath('Desktop'); Name = 'DeepSpace.lnk' },
    @{ Dir = [Environment]::GetFolderPath('Programs'); Name = 'DeepSpace.lnk' }
)

foreach ($target in $targets) {
    $lnk = $shell.CreateShortcut((Join-Path $target.Dir $target.Name))
    $lnk.TargetPath = $exe
    $lnk.WorkingDirectory = $root
    $lnk.IconLocation = "$exe,0"
    $lnk.Description = 'DeepSpace'
    $lnk.Save()
}

Write-Host 'Shortcuts created on Desktop and Start Menu.'
