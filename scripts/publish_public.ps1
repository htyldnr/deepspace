# DeepSpace public release script.
# Publish the committed HEAD as a clean snapshot to the public repository.
# Usage (from project root, after committing and pushing the private repo):
#   powershell -ExecutionPolicy Bypass -File scripts\publish_public.ps1
# Options: -DryRun (build the snapshot commit and print the plan without pushing)
#          -Remote public   -Branch main
# Keep this file ASCII-only so Windows PowerShell 5.1 reads it correctly without a BOM.
param(
  [string]$Remote = 'public',
  [string]$Branch = 'main',
  [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$dirty = git status --porcelain
if ($LASTEXITCODE -ne 0) { throw 'Cannot read git status. Run this script inside the git repository.' }
if ($dirty) { throw 'Working tree has uncommitted changes. Commit and push to the private repo first.' }

$Pyproject = Get-Content -Raw -Encoding UTF8 pyproject.toml
$VersionMatch = [regex]::Match($Pyproject, '(?m)^version\s*=\s*"([^"]+)"')
if (!$VersionMatch.Success) { throw 'Cannot read version from pyproject.toml.' }
$Version = $VersionMatch.Groups[1].Value
$Tag = "v$Version"

# The public update feed must point at the same version before it is exposed.
# A human/maintainer updates the notes, release URL and assets; the script only
# checks the release-critical basics here and never invents assets or hashes.
$FeedPath = Join-Path $Root 'update\stable\feed.json'
if (!(Test-Path -LiteralPath $FeedPath -PathType Leaf)) {
  throw 'Missing public update feed: update/stable/feed.json.'
}
try {
  $Feed = Get-Content -Raw -Encoding UTF8 -LiteralPath $FeedPath | ConvertFrom-Json
} catch {
  throw "Invalid JSON in update/stable/feed.json: $($_.Exception.Message)"
}
if ([int]$Feed.schema -ne 1 -or [string]$Feed.channel -ne 'stable' -or [string]$Feed.latest -ne $Version) {
  throw "update/stable/feed.json must have schema=1, channel=stable and latest=$Version before publishing."
}

$CommitHead = (git rev-parse HEAD).Trim()
if ($LASTEXITCODE -ne 0 -or !$CommitHead) { throw 'Cannot resolve HEAD.' }
$ExpectedTree = (git rev-parse ($CommitHead + '^{tree}')).Trim()

$RemoteUrl = (git remote get-url $Remote 2>$null)
if ($LASTEXITCODE -ne 0 -or !$RemoteUrl) { throw "Missing public remote '$Remote' (e.g. git remote add public https://github.com/htyldnr/deepspace.git)." }
if ($RemoteUrl -notmatch 'github\.com[:/]htyldnr/deepspace(\.git)?$') {
  throw "Refusing to publish: remote '$Remote' ($RemoteUrl) is not the public repo htyldnr/deepspace."
}

$Tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("deepspace-public-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $Tmp | Out-Null
try {
  git -C $Tmp init -q -b $Branch
  if ($LASTEXITCODE -ne 0) { throw 'Failed to initialize temporary repository.' }

  # 1) Fetch the exact committed tree and blobs from the local repository.
  # No working-tree export, archive tool or line-ending conversion is involved,
  # so file bytes, non-ASCII names and executable bits stay identical to HEAD.
  git -C $Tmp fetch -q --no-tags $Root $CommitHead
  if ($LASTEXITCODE -ne 0) { throw 'Failed to fetch HEAD from the local repository.' }
  $Fetched = (git -C $Tmp rev-parse FETCH_HEAD).Trim()
  $Tree = (git -C $Tmp rev-parse ($Fetched + '^{tree}')).Trim()
  if ($Fetched -ne $CommitHead -or $Tree -ne $ExpectedTree) { throw 'Fetched snapshot does not match local HEAD tree.' }

  # 2) Reject duplicate tags and use the current public main commit as parent.
  $ExistingTag = git -C $Tmp ls-remote --tags $RemoteUrl "refs/tags/$Tag"
  if ($LASTEXITCODE -ne 0) { throw "Cannot reach public repository: $RemoteUrl" }
  if ($ExistingTag) { throw "Tag $Tag already exists on the public repository. Bump the version first." }

  $ExistingMain = git -C $Tmp ls-remote --heads $RemoteUrl "refs/heads/$Branch"
  $Parent = $null
  if ($ExistingMain) {
    $Parent = ($ExistingMain -split '\s+')[0]
    git -C $Tmp fetch -q --depth=1 $RemoteUrl $Parent
    if ($LASTEXITCODE -ne 0) { throw 'Cannot fetch the current public commit as parent.' }
  }

  # 3) Create one snapshot commit (parent = previous public main if present).
  # The tree is byte-for-byte the same Git tree as the tested private HEAD;
  # only the commit wrapper and parent chain are new, so private history is not exposed.
  if ($Parent) {
    $Commit = git -C $Tmp -c user.name=htyldnr -c user.email=htyldnr@users.noreply.github.com commit-tree $Tree -p $Parent -m "release: DeepSpace $Tag"
  } else {
    $Commit = git -C $Tmp -c user.name=htyldnr -c user.email=htyldnr@users.noreply.github.com commit-tree $Tree -m "release: DeepSpace $Tag"
  }
  if ($LASTEXITCODE -ne 0 -or !$Commit) { throw 'Failed to create release commit.' }
  $Commit = $Commit.Trim()
  git -C $Tmp update-ref "refs/heads/$Branch" $Commit
  git -C $Tmp tag $Tag $Commit

  if ($DryRun) {
    $ParentText = 'none'
    if ($Parent) { $ParentText = $Parent }
    Write-Host "DryRun: would publish $Tag to $RemoteUrl (commit $Commit, parent $ParentText, tree $Tree)"
    return
  }

  # 4) Fast-forward push of main plus the version tag (public history is append-only).
  git -C $Tmp push $RemoteUrl "${Branch}:refs/heads/${Branch}" "refs/tags/$Tag"
  if ($LASTEXITCODE -ne 0) { throw 'Push to public repository failed. Check write access and retry.' }
  Write-Host "Published DeepSpace $Tag to $RemoteUrl (tree $Tree)"
} finally {
  Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
}
