# Removes ExplainKit from Windows. Your videos stay.
# It deletes only what the installer made, by name: whatever else is in the folder is left there.
$ErrorActionPreference = 'Continue'
$root = $PSScriptRoot

$state = Join-Path $root 'install.json'
if (-not $root -or -not (Test-Path -LiteralPath $state) -or -not (Select-String -LiteralPath $state -Pattern '"app": *"explainkit"' -Quiet)) {
    Write-Host '  ExplainKit is not installed here.'
    return
}
Write-Host ''
Write-Host '  Closing ExplainKit'
$told = Get-Content -LiteralPath $state -Raw -Encoding UTF8 | ConvertFrom-Json
$node = $told.node
$videos = Join-Path $env:USERPROFILE 'ExplainKit'
if ($told.home) { $videos = $told.home }
if ($env:EXPLAINKIT_HOME) { $videos = $env:EXPLAINKIT_HOME }
if ($node -and (Test-Path -LiteralPath $node)) { & $node (Join-Path $root 'launch.mjs') --stop | Out-Host }

Write-Host '  Removing the program'
foreach ($place in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
    foreach ($name in @('ExplainKit.lnk', 'Remove ExplainKit.lnk')) {
        if ($place) { Remove-Item -LiteralPath (Join-Path $place $name) -Force -ErrorAction SilentlyContinue }
    }
}
foreach ($name in @('versions', 'runtime', 'browsers', 'voice', 'downloads', 'cache', 'run', 'log', 'backup', 'icons')) {
    $one = Join-Path $root $name
    # a program that has just closed can hold its files for a moment
    foreach ($try in 1..10) {
        if (-not (Test-Path -LiteralPath $one)) { break }
        Remove-Item -LiteralPath $one -Recurse -Force -ErrorAction SilentlyContinue
        if (Test-Path -LiteralPath $one) { Start-Sleep -Milliseconds 700 }
    }
}
foreach ($name in @('current.json', 'went-back.json', 'launch.mjs', 'open.sh', 'uninstall.sh', 'install.json', 'uninstall.ps1')) {
    Remove-Item -LiteralPath (Join-Path $root $name) -Force -ErrorAction SilentlyContinue
}
if (-not (Get-ChildItem -LiteralPath $root -Force)) { Set-Location $env:USERPROFILE; Remove-Item -LiteralPath $root -Force }

# the settings can hold a key, so they go; the videos are yours, so they stay
foreach ($name in @('settings.json', 'brain-usage.json', '.running')) { Remove-Item -LiteralPath (Join-Path $videos $name) -Force -ErrorAction SilentlyContinue }
Write-Host ''
Write-Host '  ExplainKit is gone. Your settings and your key were deleted from this computer.'
if (Test-Path -LiteralPath (Join-Path $videos 'videos')) { Write-Host "  Your videos are still in $videos" }
Write-Host ''
if ($Host.Name -eq 'ConsoleHost' -and -not $env:CI) { Start-Sleep -Seconds 6 }
