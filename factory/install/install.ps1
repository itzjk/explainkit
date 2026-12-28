# ExplainKit installer for Windows 10 and 11.
#
#   powershell -ExecutionPolicy ByPass -c "irm <address>/install.ps1 | iex"
#
# What it does: puts everything in .explainkit inside your own user folder (no administrator password), makes an
# "ExplainKit" icon on the Desktop and in the Start menu, and opens it. It uses the Node and ffmpeg you already have if they
# are good enough, and gets the official ones, with their checksum compared, if not.
# Paste it again to repair or update. If it was cut, paste it again: it goes on from there.
# To remove it: "Remove ExplainKit" in the Start menu. Your videos stay in the ExplainKit folder.
#
#   $env:EXPLAINKIT_SOURCE    another address, or a folder of this computer
#   $env:EXPLAINKIT_DIR       another place for the program
#   $env:EXPLAINKIT_NO_OPEN   set to 1: does not open the page at the end
#
# It works with the PowerShell 5.1 that Windows brings and with PowerShell 7.

function Install-ExplainKit {
    # These three lines are filled in when a version is made (install/make-release.mjs).
    $address = '@ADDRESS@'
    $setup = '@SETUP@'
    $setupSha256 = '@SETUP_SHA256@'

    $nodeVersion = '24.24.0'
    $ErrorActionPreference = 'Stop'
    $source = $address
    if ($env:EXPLAINKIT_SOURCE) { $source = $env:EXPLAINKIT_SOURCE }
    $root = Join-Path $env:USERPROFILE '.explainkit'
    if ($env:EXPLAINKIT_DIR) { $root = $env:EXPLAINKIT_DIR }
    $system = Join-Path $env:SystemRoot 'System32'
    $curl = Join-Path $system 'curl.exe'
    $tar = Join-Path $system 'tar.exe'

    function Write-Step([int]$number, [string]$text) { Write-Host ('  {0}/7  {1}' -f $number, $text) }
    function Test-Checksum([string]$file, [string]$sum) {
        if (-not (Test-Path -LiteralPath $file)) { return $false }
        # not Get-FileHash: this PowerShell cannot find it when it was started from PowerShell 7
        $sha = [Security.Cryptography.SHA256]::Create()
        $stream = [IO.File]::OpenRead((Resolve-Path -LiteralPath $file).ProviderPath)
        try { return (([BitConverter]::ToString($sha.ComputeHash($stream)) -replace '-', '').ToLowerInvariant() -eq $sum) }
        finally { $stream.Close(); $sha.Dispose() }
    }
    # goes on from where it was cut, and only a file with the right checksum gets its name
    function Get-Checked([string]$from, [string]$name, [string]$file, [string]$sum) {
        if (Test-Checksum $file $sum) { return $true }
        $part = "$file.part"
        if ($from -notmatch '^[a-z][a-z0-9+.-]+://') {
            $near = Join-Path $from $name
            if (-not (Test-Checksum $near $sum)) { return $false }
            Copy-Item -LiteralPath $near -Destination $file -Force
            return $true
        }
        foreach ($try in 1..6) {
            if (-not (Test-Checksum $part $sum)) {
                & $curl --fail --location --progress-bar --connect-timeout 20 --speed-limit 500 --speed-time 30 --continue-at - --output $part ($from.TrimEnd('/') + '/' + $name) | Out-Host
                $code = $LASTEXITCODE
                if ($code -eq 23) { throw 'The disk is full. Make some room and paste the line again.' }
            }
            if (Test-Checksum $part $sum) { Move-Item -LiteralPath $part -Destination $file -Force; return $true }
            if ($code -eq 0 -or $code -eq 33) { Remove-Item -LiteralPath $part -Force -ErrorAction SilentlyContinue }
            Start-Sleep -Seconds $try
        }
        return $false
    }
    # version 20 or newer, made for this processor, and with npm. An old Node cannot even read the file, and that is a no
    function Test-Node([string]$node, [string]$setupFile, [string]$cpu) {
        if (-not $node -or -not (Test-Path -LiteralPath $node)) { return $false }
        $check = Start-Process -FilePath $node -ArgumentList @(('"{0}"' -f $setupFile), '--check-node', '--arch', $cpu) -NoNewWindow -Wait -PassThru -RedirectStandardError (Join-Path $root 'run\check.txt')
        return ($check.ExitCode -eq 0)
    }

    Write-Host ''
    Write-Host '  ExplainKit: write a message, get a cartoon.'
    Write-Host ''
    Write-Step 1 'Looking at this computer'
    if ($env:OS -ne 'Windows_NT') { throw 'This installer is for Windows. On Mac and Linux use the other line.' }
    if ($source.StartsWith('@')) { throw 'This copy of the installer has no download address yet. Set EXPLAINKIT_SOURCE to an address or a folder.' }
    if ($source -match '^[a-z][a-z0-9+.-]+://' -and $source -notmatch '^(https://|http://127\.0\.0\.1|http://localhost)') { throw 'The download address has to start with https://' }
    $processor = $env:PROCESSOR_ARCHITECTURE
    if ($env:PROCESSOR_ARCHITEW6432) { $processor = $env:PROCESSOR_ARCHITEW6432 }
    switch ($processor) {
        'AMD64' { $cpu = 'x64'; $nodeSum = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc' }
        'ARM64' { $cpu = 'arm64'; $nodeSum = 'e182bd1026a6811c5ef22d8380dcc0bbb78006f752ee911f830f9b418e0da22f' }
        default { throw "This processor ($processor) is not supported." }
    }
    if (-not (Test-Path -LiteralPath $curl) -or -not (Test-Path -LiteralPath $tar)) { throw 'This Windows is too old. It needs Windows 10 version 1803 or newer.' }
    Write-Host "       Windows, $cpu"

    New-Item -ItemType Directory -Force -Path (Join-Path $root 'downloads'), (Join-Path $root 'run'), (Join-Path $root 'runtime') | Out-Null
    # one installer at a time: Windows closes this file by itself if the window is closed
    try { $lock = [IO.File]::Open((Join-Path $root 'run\installing'), 'OpenOrCreate', 'ReadWrite', 'None') }
    catch { throw 'It is already being installed in another window. Let that one finish.' }
    try {
        $setupFile = Join-Path $root "downloads\$setup"
        if (-not (Get-Checked $source $setup $setupFile $setupSha256)) { throw 'I could not get the installer files. Check the internet connection, wait a minute and paste the line again.' }

        Write-Step 2 'Getting Node, the engine'
        $node = $null
        $own = Join-Path $root 'runtime\node\node.exe'
        $found = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        $candidates = @($own)
        if ($found) { $candidates += $found.Source }
        foreach ($one in $candidates) { if (Test-Node $one $setupFile $cpu) { $node = $one; break } }
        if ($node) { Write-Host '       the one on this computer is good' }
        else {
            $name = "node-v$nodeVersion-win-$cpu"
            $zip = Join-Path $root "downloads\$name.zip"
            $arrived = $false
            if ($env:EXPLAINKIT_MIRROR) { $arrived = Get-Checked $env:EXPLAINKIT_MIRROR "$name.zip" $zip $nodeSum }
            if (-not $arrived) { $arrived = Get-Checked "https://nodejs.org/dist/v$nodeVersion" "$name.zip" $zip $nodeSum }
            if (-not $arrived) { throw 'Node did not arrive whole. Paste the line again when the internet is back: it goes on from here.' }
            $fresh = Join-Path $root 'runtime\new'
            if (Test-Path -LiteralPath $fresh) { Remove-Item -LiteralPath $fresh -Recurse -Force }
            New-Item -ItemType Directory -Force -Path $fresh | Out-Null
            # from inside the folder and with a relative name: a user name with accents confuses this program
            Push-Location -LiteralPath $fresh
            & $tar -xf "..\..\downloads\$name.zip" | Out-Host
            $code = $LASTEXITCODE
            Pop-Location
            if ($code -ne 0) { throw 'Node could not be opened. Is the disk full?' }
            if (-not (Test-Node (Join-Path $fresh "$name\node.exe") $setupFile $cpu)) { throw 'The official Node does not start on this computer. Something here is blocking it.' }
            $place = Join-Path $root 'runtime\node'
            if (Test-Path -LiteralPath $place) { Remove-Item -LiteralPath $place -Recurse -Force }
            # the antivirus holds new files for a moment
            foreach ($try in 1..20) {
                try { Move-Item -LiteralPath (Join-Path $fresh $name) -Destination $place; break }
                catch { if ($try -eq 20) { throw }; Start-Sleep -Milliseconds 500 }
            }
            Remove-Item -LiteralPath $fresh -Recurse -Force
            Remove-Item -LiteralPath $zip -Force
            $node = $own
            Write-Host '       ready'
        }

        $env:EXPLAINKIT_DIR = $root
        $env:NODE_USE_ENV_PROXY = '1'
        $more = @()
        if ($env:EXPLAINKIT_NO_OPEN) { $more = @('--no-open') }
        & $node $setupFile --source $source --first 3 @more | Out-Host
        if ($LASTEXITCODE -ne 0) { throw 'It did not finish. The reason is above. Paste the line again: it goes on from here.' }
    }
    finally { $lock.Close() }
}

# "exit" would close the person's window, so a problem is only written.
try { Install-ExplainKit } catch { Write-Host ''; Write-Host "  $($_.Exception.Message)" -ForegroundColor Yellow; Write-Host '' }
