[CmdletBinding()]
param(
    [ValidateSet("patch", "minor", "major")]
    [string]$Bump,
    [string]$Version
)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $repoRoot

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw "git is required."
}

$status = git status --porcelain
if ($status) {
    throw "Working tree is not clean. Commit or stash changes before releasing:`n$status"
}

$configPath = Join-Path $repoRoot "prism.config.json"
$packagePath = Join-Path $repoRoot "package.json"
$config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
$package = Get-Content -LiteralPath $packagePath -Raw | ConvertFrom-Json
$current = [string]$config.version
if ($current -notmatch '^\d+\.\d+\.\d+$') {
    throw "prism.config.json has invalid version '$current'. Expected x.y.z."
}
if ([string]$package.version -ne $current) {
    throw "package.json version ($($package.version)) must match prism.config.json version ($current)."
}

if ($Version) {
    $next = $Version.TrimStart("v")
} elseif ($Bump) {
    $parts = $current.Split('.') | ForEach-Object { [int]$_ }
    switch ($Bump) {
        "major" { $next = "{0}.0.0" -f ($parts[0] + 1) }
        "minor" { $next = "{0}.{1}.0" -f $parts[0], ($parts[1] + 1) }
        "patch" { $next = "{0}.{1}.{2}" -f $parts[0], $parts[1], ($parts[2] + 1) }
    }
} else {
    throw "Specify -Bump patch|minor|major or -Version x.y.z."
}

if ($next -notmatch '^\d+\.\d+\.\d+$') {
    throw "Invalid release version '$next'. Expected x.y.z."
}

$tag = "v$next"
if (git ls-remote --tags origin "refs/tags/$tag" | Select-String -Quiet $tag) {
    throw "Tag '$tag' already exists on origin."
}

$replacement = '"version": "' + $next + '"'
foreach ($path in @($configPath, $packagePath)) {
    $source = Get-Content -LiteralPath $path -Raw
    $updated = [regex]::Replace($source, '"version"\s*:\s*"[^"]+"', $replacement, 1)
    if ($updated -eq $source) {
        throw "Could not find the version field in $path."
    }
    [IO.File]::WriteAllText($path, $updated, [Text.UTF8Encoding]::new($false))
}

git add prism.config.json package.json
git commit -m "Release Pulse Studio $tag"
git push origin main

Write-Host "Published version $tag to main. GitHub Actions will build and publish the release." -ForegroundColor Green
