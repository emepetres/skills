#Requires -Version 5.1
# setup-claude-code for Windows. Idempotent: a second run reports only `ok` / `skipped`.
# Report protocol: one line per item, `<status> <item>: <detail>`,
# status in ok | created | updated | skipped | failed. Exit 1 on the first `failed`.

$ErrorActionPreference = 'Stop'

$RepoUrl     = 'https://github.com/emepetres/.claude-code.git'
$RepoPattern = 'github\.com[:/]emepetres/\.claude-code(\.git)?/?$'
$ConfigDir   = Join-Path $HOME '.claude-code'
$BinDir      = Join-Path $HOME '.local\bin'
$Shortcut    = 'ccc'
$Utf8NoBom   = New-Object System.Text.UTF8Encoding $false

function Write-Report([string]$Status, [string]$Item, [string]$Detail) {
    Write-Output ('{0,-8} {1}: {2}' -f $Status, $Item, $Detail)
}

function Stop-Setup([string]$Item, [string]$Detail) {
    Write-Report 'failed' $Item $Detail
    exit 1
}

function Invoke-ConfigGit {
    $out = & git -C $ConfigDir @args
    if ($LASTEXITCODE -ne 0) { Stop-Setup 'config' "git $($args -join ' ') exited $LASTEXITCODE" }
    $out
}

# Git call whose failure is an answer, not an error: returns stdout, or $null when git fails.
# Windows PowerShell 5.1 turns redirected native stderr into a terminating error under 'Stop'.
function Invoke-GitProbe {
    $ErrorActionPreference = 'Continue'
    $out = & git -C $ConfigDir @args 2>$null
    if ($LASTEXITCODE -ne 0) { return $null }
    $out
}

# --- Prerequisites -----------------------------------------------------------

if (-not (Get-Command git -CommandType Application -ErrorAction SilentlyContinue)) {
    Stop-Setup 'prereq' 'git not found on PATH. Install it from https://git-scm.com/downloads'
}
if (-not (Get-Command claude -CommandType Application -ErrorAction SilentlyContinue)) {
    Stop-Setup 'prereq' 'claude not found on PATH. Install Claude Code: https://docs.claude.com/en/docs/claude-code/setup'
}

# --- Config clone ------------------------------------------------------------

if (-not (Test-Path $ConfigDir)) {
    & git clone --quiet $RepoUrl $ConfigDir
    if ($LASTEXITCODE -ne 0) { Stop-Setup 'config' "git clone $RepoUrl failed" }
    Write-Report 'created' 'config' "cloned $RepoUrl into $ConfigDir"
}
else {
    $expectedTop = (Resolve-Path $ConfigDir).Path -replace '\\', '/'
    $top = Invoke-GitProbe rev-parse --show-toplevel
    if (($top -replace '\\', '/') -ne $expectedTop) {
        Stop-Setup 'config' "$ConfigDir exists but is not a git clone. Move it aside and rerun."
    }
    $remote = Invoke-GitProbe remote get-url origin
    if ($remote -notmatch $RepoPattern) {
        Stop-Setup 'config' "$ConfigDir has origin '$remote', expected emepetres/.claude-code. Fix the remote or move the directory aside."
    }
    if (Invoke-ConfigGit status --porcelain) {
        Stop-Setup 'config' "$ConfigDir has uncommitted changes. Commit, push, or discard them, then rerun."
    }
    Invoke-ConfigGit fetch --quiet origin | Out-Null
    $counts = (Invoke-ConfigGit rev-list --left-right --count 'HEAD...@{u}') -split '\s+'
    $ahead = [int]$counts[0]; $behind = [int]$counts[1]
    if ($ahead -gt 0) {
        Stop-Setup 'config' "$ConfigDir has $ahead local commit(s) not on origin ($behind behind). Push or reconcile them, then rerun."
    }
    if ($behind -gt 0) {
        Invoke-ConfigGit pull --quiet --ff-only | Out-Null
        Write-Report 'updated' 'config' "fast-forwarded $behind commit(s)"
    }
    else {
        Write-Report 'ok' 'config' 'up to date with origin'
    }
}

# --- Launchers ---------------------------------------------------------------

function Set-Launcher([string]$Name, [string]$Content) {
    $path = Join-Path $BinDir $Name
    if (Test-Path $path) {
        $current = [System.IO.File]::ReadAllText($path)
        if ($current -ceq $Content) { Write-Report 'ok' $Name 'matches template'; return }
        [System.IO.File]::WriteAllText($path, $Content, $Utf8NoBom)
        Write-Report 'updated' $Name "rewritten from template ($path)"
        Compare-Object ($current -split "\r?\n") ($Content -split "\r?\n") | ForEach-Object {
            $sign = if ($_.SideIndicator -eq '<=') { '-' } else { '+' }
            Write-Output "           $sign $($_.InputObject)"
        }
        return
    }
    [System.IO.File]::WriteAllText($path, $Content, $Utf8NoBom)
    Write-Report 'created' $Name $path
}

New-Item -ItemType Directory -Force $BinDir | Out-Null

# cmd / PowerShell. NoDefaultCurrentDirectoryInExePath keeps a claude.* in the cwd from shadowing the real one.
$launcherCmd = "@echo off`r`nsetlocal`r`nset `"NoDefaultCurrentDirectoryInExePath=1`"`r`nset `"CLAUDE_CONFIG_DIR=%USERPROFILE%\.claude-code`"`r`nclaude %*`r`nexit /b %ERRORLEVEL%`r`n"
# Git Bash
$launcherSh  = "#!/usr/bin/env bash`nexport CLAUDE_CONFIG_DIR=`"`$HOME/.claude-code`"`nexec claude `"`$@`"`n"
$shortcutCmd = "@echo off`r`n`"%~dp0claude-code.cmd`" %*`r`n"
$shortcutSh  = "#!/usr/bin/env bash`nexec `"`$(dirname `"`$0`")/claude-code`" `"`$@`"`n"

Set-Launcher 'claude-code.cmd' $launcherCmd
Set-Launcher 'claude-code' $launcherSh

# --- Shortcut ----------------------------------------------------------------

$ownShortcut = @((Join-Path $BinDir "$Shortcut.cmd"), (Join-Path $BinDir $Shortcut))
$clash = Get-Command $Shortcut -All -ErrorAction SilentlyContinue |
    Where-Object { -not ($_.CommandType -eq 'Application' -and $ownShortcut -contains $_.Source) } |
    Select-Object -First 1
if ($clash) {
    $where = if ($clash.Source) { $clash.Source } else { $clash.Definition }
    Write-Report 'skipped' $Shortcut "name already taken by $($clash.CommandType) '$where'; use claude-code instead"
}
else {
    Set-Launcher "$Shortcut.cmd" $shortcutCmd
    Set-Launcher $Shortcut $shortcutSh
}

# --- PATH --------------------------------------------------------------------

$normalize = { param($p) $p.TrimEnd('\').ToLowerInvariant() }
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$entries = @($userPath -split ';' | Where-Object { $_ } | ForEach-Object { & $normalize ([Environment]::ExpandEnvironmentVariables($_)) })
if ($entries -contains (& $normalize $BinDir)) {
    Write-Report 'ok' 'PATH' "$BinDir is on the user PATH"
}
else {
    $newPath = if ($userPath) { "$($userPath.TrimEnd(';'));$BinDir" } else { $BinDir }
    [Environment]::SetEnvironmentVariable('Path', $newPath, 'User')
    $env:Path = "$env:Path;$BinDir"
    Write-Report 'updated' 'PATH' "added $BinDir to the user PATH; open a new terminal to pick it up"
}

# --- Config dependencies -----------------------------------------------------

# The config clone owns its dependencies (ADR-0006): run its installer and pass its report through.
# It is a bash script, so it needs Git Bash: a bare `bash` on PATH is often WSL's.
$depsScript = Join-Path $ConfigDir 'install-deps.sh'
if (Test-Path $depsScript) {
    $gitBash = $env:CLAUDE_CODE_GIT_BASH_PATH
    if (-not $gitBash) {
        $gitExe = (Get-Command git -CommandType Application | Select-Object -First 1).Source
        $gitBash = Join-Path (Split-Path (Split-Path $gitExe)) 'bin\bash.exe'
    }
    if (-not (Test-Path $gitBash)) {
        Stop-Setup 'deps' "Git Bash not found at '$gitBash'. Set CLAUDE_CODE_GIT_BASH_PATH to bash.exe from Git for Windows, then rerun."
    }
    & $gitBash $depsScript
    if ($LASTEXITCODE -ne 0) { exit 1 }
}
else {
    Write-Report 'skipped' 'deps' "$ConfigDir ships no install-deps.sh"
}

# --- Smoke test --------------------------------------------------------------

$version = & (Join-Path $BinDir 'claude-code.cmd') --version
if ($LASTEXITCODE -ne 0) { Stop-Setup 'smoke' "claude-code --version exited $LASTEXITCODE" }
Write-Report 'ok' 'smoke' "claude-code --version -> $version"
