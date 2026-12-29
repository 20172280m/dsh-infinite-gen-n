# uninstall.ps1 -- Uninstall dsh-infinite-gen-n (Infinite Gen-N)
# Pure 7-bit ASCII (no UTF-8 BOM) so both `irm ... | iex` and `powershell -File uninstall.ps1`
# work reliably across all Windows locales and PowerShell 5.1 / 7+.
#
# Removes plugin directories and profile dependency/bundle entries.
# Never touches sessions/, credentials, plugin-backups/ (unless -PurgeBackups), or other plugins.
param(
  [string]$Profile = "desktop",
  [string]$DshHome = "",
  [switch]$DryRun,
  [switch]$PurgeBackups
)

$ErrorActionPreference = "Stop"
$Plugin = "dsh-infinite-gen-n"
$ScriptFilePath = $MyInvocation.MyCommand.Path

# Release BOTH PowerShell runspace $PWD and Win32 process CWD handle in case uninstall.ps1 was launched inside $DSH_HOME\plugins\dsh-infinite-gen-n.
try {
  $safeTmp = [System.IO.Path]::GetTempPath()
  Set-Location -LiteralPath $safeTmp
  [System.IO.Directory]::SetCurrentDirectory($safeTmp)
} catch {}

function U([string]$s) { [regex]::Unescape($s) }

function Finish-Script([int]$code) {
  $global:LASTEXITCODE = $code
  if ($ScriptFilePath) { exit $code }
}

function Step([string]$m) { Write-Host ""; Write-Host "==> $m" -ForegroundColor Cyan }
function Ok([string]$m)   { Write-Host "    [OK] $m" -ForegroundColor Green }
function Warn([string]$m) { Write-Host "    [!]  $m" -ForegroundColor Yellow }
function Die([string]$m, [int]$code = 3) {
  Write-Host "    [X]  $m" -ForegroundColor Red
  throw (New-Object System.Exception("GENN_ABORT:$code"))
}

function Test-IsReparsePoint([string]$targetPath) {
  if (-not (Test-Path -LiteralPath $targetPath)) { return $false }
  try {
    $item = Get-Item -LiteralPath $targetPath -Force -ErrorAction Stop
    if ($item.LinkType) { return $true }
    return [bool]($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint)
  } catch {
    return $false
  }
}

function Remove-DirectoryOrLink([string]$targetPath) {
  if (-not (Test-Path -LiteralPath $targetPath)) { return }
  $full = [System.IO.Path]::GetFullPath($targetPath)
  if (Test-IsReparsePoint $full) {
    try { [System.IO.Directory]::Delete($full, $false); return } catch {}
    try { & cmd.exe /d /c "rmdir `"$full`"" 2>$null | Out-Null; if (-not (Test-Path -LiteralPath $full)) { return } } catch {}
  }
  try {
    Get-ChildItem -LiteralPath $full -Recurse -Force -ErrorAction SilentlyContinue | ForEach-Object {
      try {
        if ($_.Attributes -band [System.IO.FileAttributes]::ReadOnly) {
          $_.Attributes = ($_.Attributes -bxor [System.IO.FileAttributes]::ReadOnly)
        }
      } catch {}
    }
  } catch {}
  Remove-Item -LiteralPath $full -Recurse -Force
}

function Resolve-SafeExecutable([string]$name) {
  $cmds = @(Get-Command $name -All -ErrorAction SilentlyContinue)
  foreach ($c in $cmds) {
    $src = [string]$c.Source
    if (-not $src -or -not (Test-Path -LiteralPath $src)) { continue }
    if ($src -match "\.(exe|cmd|bat)$") { return $src }
    if ($src -match "\.ps1$") {
      $dir = Split-Path -Parent $src
      $base = [System.IO.Path]::GetFileNameWithoutExtension($src)
      foreach ($ext in @(".exe", ".cmd", ".bat")) {
        $sibling = Join-Path $dir ($base + $ext)
        if (Test-Path -LiteralPath $sibling) { return $sibling }
      }
    }
  }
  return $null
}

function Find-DshInstallRoots {
  $roots = @()
  if ($env:DSH_DESKTOP_INSTALL) { $roots += $env:DSH_DESKTOP_INSTALL }
  if ($env:LOCALAPPDATA) {
    $roots += (Join-Path $env:LOCALAPPDATA "Programs\DeepSeek Harness")
    $roots += (Join-Path $env:LOCALAPPDATA "Programs\DSH Desktop")
  }
  if ($env:ProgramFiles) {
    $roots += (Join-Path $env:ProgramFiles "DeepSeek Harness")
    $roots += (Join-Path $env:ProgramFiles "DSH Desktop")
  }
  foreach ($key in @(
    "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*"
  )) {
    try {
      Get-ItemProperty $key -ErrorAction SilentlyContinue |
        Where-Object { $_.DisplayName -match "DeepSeek Harness|DSH Desktop" -and $_.InstallLocation } |
        ForEach-Object { $roots += [string]$_.InstallLocation }
    } catch {}
  }
  return $roots | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique
}

function Get-RuntimeDepDirs {
  $dirs = @()
  if ($DshHome -and (Test-Path -LiteralPath $DshHome)) {
    $rtParent = Join-Path $DshHome "dsh-runtimes"
    if (Test-Path -LiteralPath $rtParent) {
      Get-ChildItem -LiteralPath $rtParent -Directory -ErrorAction SilentlyContinue | ForEach-Object {
        $dep = Join-Path $_.FullName "dependencies"
        if (Test-Path -LiteralPath $dep) { $dirs += $dep }
      }
    }
  }
  foreach ($root in (Find-DshInstallRoots)) {
    $rtParent = Join-Path $root "resources\runtime"
    if (Test-Path -LiteralPath $rtParent) {
      Get-ChildItem -LiteralPath $rtParent -Directory -ErrorAction SilentlyContinue | ForEach-Object {
        $dep = Join-Path $_.FullName "dependencies"
        if (Test-Path -LiteralPath $dep) { $dirs += $dep }
      }
    }
  }
  return $dirs
}

function Get-NodeBinary {
  if ($env:DSH_NODE_EXECUTABLE -and (Test-Path -LiteralPath $env:DSH_NODE_EXECUTABLE)) {
    return $env:DSH_NODE_EXECUTABLE
  }
  foreach ($dep in (Get-RuntimeDepDirs)) {
    foreach ($rel in @("node\bin\node.exe", "node\node.exe")) {
      $n = Join-Path $dep $rel
      if (Test-Path -LiteralPath $n) { return $n }
    }
  }
  return (Resolve-SafeExecutable "node")
}

function Get-DshBundledPnpm {
  foreach ($dep in (Get-RuntimeDepDirs)) {
    $nodeBin = $null
    foreach ($rel in @("node\bin\node.exe", "node\node.exe")) {
      $candNode = Join-Path $dep $rel
      if (Test-Path -LiteralPath $candNode) { $nodeBin = $candNode; break }
    }
    if (-not $nodeBin) { continue }
    foreach ($pRel in @("pnpm\bin\pnpm.mjs", "pnpm\bin\pnpm.cjs")) {
      $candPnpm = Join-Path $dep $pRel
      if (Test-Path -LiteralPath $candPnpm) { return @{ File = $nodeBin; Prefix = @($candPnpm) } }
    }
  }
  $safePnpm = Resolve-SafeExecutable "pnpm"
  if ($safePnpm) { return @{ File = $safePnpm; Prefix = @() } }
  return $null
}

function Get-DshCommand {
  $safeDsh = Resolve-SafeExecutable "dsh"
  if ($safeDsh) { return @{ File = $safeDsh; Prefix = @() } }
  foreach ($root in (Find-DshInstallRoots)) {
    foreach ($rel in @("resources\runtime\cli\bin\dsh.cmd", "resources\runtime\cli\bin\dsh.exe")) {
      $cli = Join-Path $root $rel
      if (Test-Path -LiteralPath $cli) { return @{ File = $cli; Prefix = @() } }
    }
  }
  return $null
}

function Invoke-NativeQuiet([string]$exe, [string[]]$argList, [string]$workDir = "") {
  $oldEap = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  if ($workDir) { Push-Location -LiteralPath $workDir }
  try {
    $output = & $exe @argList 2>&1
    $code = if ($null -ne $LASTEXITCODE) { [int]$LASTEXITCODE } else { 0 }
    return @{ Code = $code; Output = ($output | Out-String) }
  } catch {
    return @{ Code = 1; Output = $_.Exception.Message }
  } finally {
    if ($workDir) { Pop-Location }
    $ErrorActionPreference = $oldEap
  }
}

try {
  if (-not $DshHome) {
    if ($env:DSH_HOME -and (Test-Path -LiteralPath $env:DSH_HOME)) {
      $DshHome = $env:DSH_HOME
    } else {
      foreach ($cand in @(
        $(if ($env:USERPROFILE) { Join-Path $env:USERPROFILE ".dsh" }),
        $(if ($env:APPDATA) { Join-Path $env:APPDATA "DeepSeek Harness\dsh-home" }),
        $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA "DeepSeek Harness\dsh-home" })
      )) {
        if ($cand -and (Test-Path -LiteralPath $cand)) { $DshHome = $cand; break }
      }
    }
  }
  if (-not $DshHome -or -not (Test-Path -LiteralPath $DshHome)) {
    Die ((U 'DSH_HOME \u4e0d\u5b58\u5728\uff1a{0}\uff08\u8bf7\u7528 -DshHome \u6307\u5b9a\uff09') -f $DshHome)
  }
  $DshHome = (Resolve-Path -LiteralPath $DshHome).ProviderPath
  Step "DSH_HOME = $DshHome"

  $running = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match "^(DeepSeek Harness|DSH Desktop)$" })
  if ($running.Count -gt 0) {
    Warn (U '\u68c0\u6d4b\u5230 DeepSeek Harness \u6b63\u5728\u8fd0\u884c\uff1b\u5378\u8f7d\u540e\u8bf7\u91cd\u542f\u4e00\u6b21\u5e94\u7528')
  }

  # Clean managed AGENTS.md section before removing plugin files.
  $agentsHelper = Join-Path $DshHome "plugins\$Plugin\lib\host-patch\agents-md.js"
  if (Test-Path -LiteralPath $agentsHelper) {
    if ($DryRun) {
      Ok ((U 'DRY-RUN \u5c06\u6e05\u7406 {0}\\AGENTS.md \u4e2d\u7684\u53d7\u7ba1\u533a\u5757') -f $DshHome)
    } else {
      $nodeBin = Get-NodeBinary
      if ($nodeBin) {
        $res = Invoke-NativeQuiet $nodeBin @($agentsHelper, "remove", $DshHome)
        if ($res.Code -eq 0) {
          Ok ((U '\u5df2\u6e05\u7406 {0}\\AGENTS.md \u4e2d\u7684\u53d7\u7ba1\u533a\u5757') -f $DshHome)
        }
      }
    }
  }

  $profileDir = Join-Path $DshHome "profiles\$Profile"
  $pj = Join-Path $profileDir "package.json"

  Step (U '\u6e05\u7406 profile \u4f9d\u8d56\u4e0e pnpm \u9501\u6587\u4ef6')
  if (-not $DryRun -and (Test-Path -LiteralPath $pj)) {
    if ($Profile.ToLowerInvariant() -eq "desktop") {
      $pnpmCmd = Get-DshBundledPnpm
      if ($null -ne $pnpmCmd) {
        $res = Invoke-NativeQuiet $pnpmCmd.File (@($pnpmCmd.Prefix) + @("remove", $Plugin)) $profileDir
        if ($res.Code -eq 0) {
          Ok ((U '\u5df2\u901a\u8fc7 pnpm remove \u79fb\u9664 {0}\uff08\u540c\u6b65\u66f4\u65b0 pnpm-lock.yaml\uff09') -f $Plugin)
        }
      }
    } else {
      $dsh = Get-DshCommand
      if ($null -ne $dsh) {
        $oldDshHome = $env:DSH_HOME
        $env:DSH_HOME = $DshHome
        try {
          $res = Invoke-NativeQuiet $dsh.File (@($dsh.Prefix) + @("plugin", "--profile", $Profile, "remove", $Plugin))
          if ($res.Code -eq 0) {
            Ok ((U '\u5df2\u901a\u8fc7 dsh plugin remove \u79fb\u9664 {0}') -f $Plugin)
          }
        } finally {
          if ($null -eq $oldDshHome) { Remove-Item Env:DSH_HOME -ErrorAction SilentlyContinue }
          else { $env:DSH_HOME = $oldDshHome }
        }
      }
    }
  }

  if (Test-Path -LiteralPath $pj) {
    try {
      $nodeBin = Get-NodeBinary
      if ($nodeBin -and (-not $DryRun)) {
        $js = "const fs=require('node:fs');const [f,p]=process.argv.slice(1);const j=JSON.parse(fs.readFileSync(f,'utf8'));let c=false;for(const s of ['dependencies','devDependencies','peerDependencies']){if(j[s]&&Object.prototype.hasOwnProperty.call(j[s],p)){delete j[s][p];c=true;}}if(j.dsh&&j.dsh.profile&&Array.isArray(j.dsh.profile.bundles)){const b=j.dsh.profile.bundles.filter(x=>x!==p);if(b.length!==j.dsh.profile.bundles.length){j.dsh.profile.bundles=b;c=true;}}if(c){const tmp=f+'.genn.tmp';fs.writeFileSync(tmp,JSON.stringify(j,null,2)+'\n');fs.renameSync(tmp,f);}process.stdout.write(c?'CHANGED':'CLEAN');"
        $res = Invoke-NativeQuiet $nodeBin @("-e", $js, $pj, $Plugin)
        if ($res.Code -eq 0) {
          if ($res.Output -match "CHANGED") { Ok ((U '\u5df2\u4ece package.json \u79fb\u9664 {0}') -f $Plugin) }
          else { Ok ((U 'package.json \u4e2d\u5df2\u65e0 {0} \u6b8b\u7559') -f $Plugin) }
        }
      } else {
        $json = Get-Content -LiteralPath $pj -Raw -Encoding UTF8 | ConvertFrom-Json
        $changed = $false
        foreach ($sec in @("dependencies", "devDependencies", "peerDependencies")) {
          $prop = $json.PSObject.Properties[$sec]
          if ($prop -and $prop.Value -and ($prop.Value.PSObject.Properties.Name -contains $Plugin)) {
            if ($DryRun) { Ok ((U 'DRY-RUN \u5c06\u4ece {0} \u79fb\u9664 {1}') -f $sec, $Plugin) }
            else { $prop.Value.PSObject.Properties.Remove($Plugin); $changed = $true }
          }
        }
        if ($json.dsh -and $json.dsh.profile -and ($json.dsh.profile.PSObject.Properties.Name -contains "bundles")) {
          $bundles = @($json.dsh.profile.bundles | Where-Object { $_ })
          if ($bundles -contains $Plugin) {
            if ($DryRun) { Ok ((U 'DRY-RUN \u5c06\u4ece dsh.profile.bundles \u79fb\u9664 {0}') -f $Plugin) }
            else {
              $rem = @($bundles | Where-Object { $_ -ne $Plugin })
              $json.dsh.profile | Add-Member -NotePropertyName "bundles" -NotePropertyValue ([object[]]$rem) -Force
              $changed = $true
            }
          }
        }
        if ($changed) {
          $serialized = ($json | ConvertTo-Json -Depth 30)
          $serialized = [regex]::Replace($serialized, '("bundles"\s*:\s*)"([^"\\]+)"', '$1[ "$2" ]')
          $serialized = [regex]::Replace($serialized, '("bundles"\s*:\s*)null', '$1[]')
          [System.IO.File]::WriteAllText($pj, ($serialized + "`n"), (New-Object System.Text.UTF8Encoding($false)))
          Ok ((U '\u5df2\u4ece package.json \u79fb\u9664 {0}') -f $Plugin)
        } elseif (-not $DryRun) {
          Ok ((U 'package.json \u4e2d\u5df2\u65e0 {0} \u6b8b\u7559') -f $Plugin)
        }
      }
    } catch {
      Warn ((U '\u8bfb\u5199 {0} \u5931\u8d25\uff1a{1}') -f $pj, $_.Exception.Message)
    }
  } else {
    Warn ((U 'profile package.json \u4e0d\u5b58\u5728\uff1a{0}') -f $pj)
  }

  $targets = @(
    (Join-Path $DshHome "profiles\$Profile\node_modules\$Plugin"),
    (Join-Path $DshHome "node_modules\$Plugin"),
    (Join-Path $DshHome "plugins\$Plugin")
  )

  Step (U '\u5220\u9664\u5b89\u88c5\u76ee\u5f55')
  foreach ($t in $targets) {
    if ((Test-Path -LiteralPath $t) -or (Test-IsReparsePoint $t)) {
      if ($DryRun) {
        Ok ((U 'DRY-RUN \u5c06\u5220\u9664 {0}') -f $t)
      } else {
        try {
          Remove-DirectoryOrLink $t
          Ok ((U '\u5df2\u5220\u9664 {0}') -f $t)
        } catch {
          Warn ((U '\u5220\u9664\u5931\u8d25\uff08\u53ef\u80fd\u88ab\u5360\u7528\uff09\uff1a{0} -- \u8bf7\u9000\u51fa\u5e94\u7528\u540e\u91cd\u8bd5') -f $t)
        }
      }
    } else {
      Ok ((U '\u5df2\u6e05\u7406\u6216\u4e0d\u5b58\u5728\uff1a{0}') -f $t)
    }
  }

  if ($PurgeBackups) {
    $bk = Join-Path $DshHome "plugin-backups"
    if (Test-Path -LiteralPath $bk) {
      if ($DryRun) { Ok ((U 'DRY-RUN \u5c06\u5220\u9664 {0}') -f $bk) }
      else { Remove-DirectoryOrLink $bk; Ok (U '\u5df2\u5220\u9664 plugin-backups') }
    }
  }

  Write-Host ""
  if ($DryRun) {
    Write-Host (U 'DRY-RUN \u5b8c\u6210\uff0c\u672a\u6539\u52a8\u4efb\u4f55\u6587\u4ef6\u3002') -ForegroundColor Yellow
  } else {
    Write-Host ((U 'UNINSTALL-OK\uff1a\u5df2\u5378\u8f7d {0}\uff08\u91cd\u542f DeepSeek Harness \u540e\u751f\u6548\uff09') -f $Plugin) -ForegroundColor Green
  }
  Finish-Script 0
  return
} catch {
  $msg = $_.Exception.Message
  if ($msg -match "^GENN_ABORT:(\d+)$") {
    Finish-Script ([int]$Matches[1])
    return
  }
  Write-Host ("    [X]  " + $msg) -ForegroundColor Red
  Finish-Script 3
  return
}
