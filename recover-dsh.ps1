# recover-dsh.ps1 -- Restore official DSH app.asar from backup and quarantine plugin
# Pure 7-bit ASCII (no UTF-8 BOM) so it parses cleanly under all Windows PowerShell 5.1 locales.
#
# Principles:
#   1. Never delete user sessions, credentials, or workspace data.
#   2. Copy official app.asar.bak back to app.asar with SHA256 verification, then move unpacked app/ aside.
#   3. Quarantine plugin directories into $DSH_HOME\plugin-backups instead of destroying them.
#   4. Zero dependency on Node.js or plugin JS being runnable.
#
# Usage:
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\recover-dsh.ps1 -DryRun
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\recover-dsh.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\recover-dsh.ps1 -ForceClose
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\recover-dsh.ps1 -KeepPlugin
param(
  [string]$InstallDir = "",
  [string]$DshHome = "",
  [string]$Profile = "desktop",
  [switch]$DryRun,
  [switch]$ForceClose,
  [switch]$KeepPlugin
)

$ErrorActionPreference = "Stop"
$Plugin = "dsh-infinite-gen-n"
$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"
# Release BOTH PowerShell $PWD and Win32 process CWD handle before moving the plugin directory into plugin-backups.
try {
  $safeTmp = [System.IO.Path]::GetTempPath()
  Set-Location -LiteralPath $safeTmp
  [System.IO.Directory]::SetCurrentDirectory($safeTmp)
} catch {}

function U([string]$s) { [regex]::Unescape($s) }
function Step([string]$m) { Write-Host ""; Write-Host "==> $m" -ForegroundColor Cyan }
function Ok([string]$m)   { Write-Host "    [OK] $m" -ForegroundColor Green }
function Warn([string]$m) { Write-Host "    [!]  $m" -ForegroundColor Yellow }
function Info([string]$m) { Write-Host "    $m" }

function Get-Sha256Hex([string]$file) {
  $sha = [System.Security.Cryptography.SHA256]::Create()
  $stream = [System.IO.File]::OpenRead($file)
  try {
    return ([System.BitConverter]::ToString($sha.ComputeHash($stream))).Replace("-", "")
  } finally {
    $stream.Dispose()
    $sha.Dispose()
  }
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

function Get-ExistingInstallDirs {
  if ($InstallDir) {
    $explicit = [System.IO.Path]::GetFullPath($InstallDir).TrimEnd("\")
    if (Test-Path -LiteralPath (Join-Path $explicit "resources")) { return @($explicit) }
    throw ((U '\u6307\u5b9a\u7684\u5b89\u88c5\u76ee\u5f55\u65e0\u6548\uff08\u7f3a\u5c11 resources\uff09\uff1a{0}') -f $InstallDir)
  }
  $cands = @()
  if ($env:DSH_DESKTOP_INSTALL) { $cands += $env:DSH_DESKTOP_INSTALL }
  if ($env:LOCALAPPDATA) {
    $cands += (Join-Path $env:LOCALAPPDATA "Programs\DeepSeek Harness")
    $cands += (Join-Path $env:LOCALAPPDATA "Programs\DSH Desktop")
    $cands += (Join-Path $env:LOCALAPPDATA "DeepSeek Harness")
  }
  if ($env:ProgramFiles) {
    $cands += (Join-Path $env:ProgramFiles "DeepSeek Harness")
    $cands += (Join-Path $env:ProgramFiles "DSH Desktop")
    $cands += (Join-Path $env:ProgramFiles "deepseek")
  }
  $pf86 = [Environment]::GetEnvironmentVariable("ProgramFiles(x86)")
  if ($pf86) {
    $cands += (Join-Path $pf86 "DeepSeek Harness")
    $cands += (Join-Path $pf86 "deepseek")
  }
  foreach ($key in @(
    "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*"
  )) {
    try {
      Get-ItemProperty $key -ErrorAction SilentlyContinue |
        Where-Object { $_.DisplayName -match "DeepSeek Harness|DSH Desktop" -and $_.InstallLocation } |
        ForEach-Object { $cands += [string]$_.InstallLocation }
    } catch {}
  }
  foreach ($p in @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
    $_.ExecutablePath -and $_.Name -match "DeepSeek Harness|DSH Desktop"
  })) {
    try { $cands += Split-Path -Parent $p.ExecutablePath } catch {}
  }
  $seen = @{}
  $out = @()
  foreach ($c in $cands) {
    if (-not $c) { continue }
    try { $full = [System.IO.Path]::GetFullPath($c).TrimEnd("\") } catch { continue }
    $k = $full.ToLowerInvariant()
    if ($seen.ContainsKey($k)) { continue }
    $seen[$k] = $true
    if (Test-Path -LiteralPath (Join-Path $full "resources")) { $out += $full }
  }
  return $out
}

function Restore-HostInstall([string]$root) {
  $res = Join-Path $root "resources"
  $asar = Join-Path $res "app.asar"
  $bak = $asar + ".bak"
  $appDir = Join-Path $res "app"
  Step ((U '\u68c0\u67e5\u684c\u9762\u5b89\u88c5\u76ee\u5f55\uff1a{0}') -f $root)

  $hasBak = Test-Path -LiteralPath $bak
  $hasAsar = Test-Path -LiteralPath $asar
  if (-not $hasBak -and -not $hasAsar) {
    Warn (U '\u672a\u627e\u5230 app.asar \u6216 app.asar.bak\uff0c\u8df3\u8fc7\u8be5\u76ee\u5f55\uff08\u4e0d\u662f\u53ef\u8bc6\u522b\u7684\u89e3\u5305\u5b89\u88c5\uff09')
    return $false
  }

  if ($hasBak -and -not $hasAsar) {
    if ($DryRun) {
      Ok (U 'DRY-RUN \u5c06\u590d\u5236\u539f\u7248\u5907\u4efd app.asar.bak -> app.asar \u5e76\u6821\u9a8c\u54c8\u5e0c')
    } else {
      $tmp = Join-Path $res ("app.asar.recover-" + $Stamp + ".tmp")
      Copy-Item -LiteralPath $bak -Destination $tmp -Force
      $hashBak = Get-Sha256Hex $bak
      $hashTmp = Get-Sha256Hex $tmp
      if ($hashBak -ne $hashTmp) {
        Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
        throw ((U 'app.asar \u6062\u590d\u526f\u672c\u54c8\u5e0c\u4e0d\u4e00\u81f4\uff1a{0}') -f $tmp)
      }
      Move-Item -LiteralPath $tmp -Destination $asar -Force
      Ok ((U '\u5df2\u6062\u590d\u539f\u7248 app.asar\uff08SHA256 {0}...\uff09') -f $hashBak.Substring(0, 16))
    }
  } elseif ($hasAsar) {
    Ok (U 'app.asar \u5df2\u5b58\u5728\uff0c\u4fdd\u6301\u5b98\u65b9\u5f52\u6863\u52a0\u8f7d\u4f18\u5148\u7ea7')
  } else {
    Warn (U '\u53ea\u6709 app.asar.bak \u4e4b\u5916\u7684\u5f02\u5e38\u72b6\u6001\uff0c\u672a\u6539\u52a8')
    return $false
  }

  if (Test-Path -LiteralPath $appDir) {
    $dest = Join-Path $res ("app.infinite-gen-n-recovered-" + $Stamp)
    $n = 1
    while (Test-Path -LiteralPath $dest) {
      $dest = Join-Path $res ("app.infinite-gen-n-recovered-" + $Stamp + "-" + $n)
      $n++
    }
    if ($DryRun) {
      Ok ((U 'DRY-RUN \u5c06\u628a\u89e3\u5305\u76ee\u5f55\u79fb\u51fa\u52a0\u8f7d\u8def\u5f84\uff1a{0} -> {1}') -f $appDir, $dest)
    } else {
      try {
        Move-Item -LiteralPath $appDir -Destination $dest
        Ok ((U '\u5df2\u9694\u79bb\u89e3\u5305\u76ee\u5f55\uff1a{0}') -f $dest)
      } catch {
        Warn ((U '\u89e3\u5305\u76ee\u5f55\u65e0\u6cd5\u79fb\u8d70\uff08{0}\uff09\uff1bapp.asar \u5df2\u5b58\u5728\u65f6 Electron \u4f1a\u4f18\u5148\u52a0\u8f7d\u5b98\u65b9\u5f52\u6863') -f $_.Exception.Message)
      }
    }
  } else {
    Ok (U '\u672a\u53d1\u73b0\u89e3\u5305 app \u76ee\u5f55\uff0c\u65e0\u9700\u9694\u79bb')
  }
  return $true
}

function Remove-PluginFromProfileJson([string]$profileDir) {
  $pj = Join-Path $profileDir "package.json"
  if (-not (Test-Path -LiteralPath $pj)) {
    Warn ((U 'profile package.json \u4e0d\u5b58\u5728\uff1a{0}') -f $pj)
    return
  }
  $raw = Get-Content -LiteralPath $pj -Raw -Encoding UTF8
  $json = $raw | ConvertFrom-Json
  $changed = $false
  foreach ($sec in @("dependencies", "devDependencies", "peerDependencies")) {
    $prop = $json.PSObject.Properties[$sec]
    if ($prop -and $prop.Value -and ($prop.Value.PSObject.Properties.Name -contains $Plugin)) {
      if ($DryRun) { Ok ((U 'DRY-RUN \u5c06\u4ece package.json.{0} \u79fb\u9664 {1}') -f $sec, $Plugin) }
      else { $prop.Value.PSObject.Properties.Remove($Plugin); $changed = $true }
    }
  }
  if ($json.dsh -and $json.dsh.profile -and $json.dsh.profile.bundles) {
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
    $backup = "$pj.infinite-gen-n-recovery-$Stamp.bak"
    Copy-Item -LiteralPath $pj -Destination $backup -Force
    $serialized = ($json | ConvertTo-Json -Depth 30)
    $serialized = [regex]::Replace($serialized, '("bundles"\s*:\s*)"([^"\\]+)"', '$1[ "$2" ]')
    $serialized = [regex]::Replace($serialized, '("bundles"\s*:\s*)null', '$1[]')
    [System.IO.File]::WriteAllText($pj, ($serialized + "`n"), (New-Object System.Text.UTF8Encoding($false)))
    Ok ((U '\u5df2\u4ece profile \u79fb\u9664 {0} \u7684\u4f9d\u8d56/\u9884\u8bbe\u5305\u6761\u76ee\uff08\u539f\u6587\u4ef6\u5907\u4efd\uff1a{1}\uff09') -f $Plugin, $backup)
  } else {
    Ok ((U 'profile package.json \u4e2d\u5df2\u65e0 {0} \u6d3b\u8dc3\u5f15\u7528') -f $Plugin)
  }
}

function Quarantine-PluginDirs {
  $profileDir = Join-Path $DshHome "profiles\$Profile"
  $targets = @(
    (Join-Path $DshHome "plugins\$Plugin"),
    (Join-Path $DshHome "node_modules\$Plugin"),
    (Join-Path $profileDir "node_modules\$Plugin")
  )
  $backupRoot = Join-Path $DshHome "plugin-backups"
  $i = 0
  foreach ($t in $targets) {
    if (-not (Test-Path -LiteralPath $t) -and -not (Test-IsReparsePoint $t)) { continue }
    $i++
    $dest = Join-Path $backupRoot ("recovered-" + $Plugin + "-" + $Stamp + "-" + $i)
    if ($DryRun) {
      Ok ((U 'DRY-RUN \u5c06\u9694\u79bb\u63d2\u4ef6\u76ee\u5f55\uff1a{0} -> {1}') -f $t, $dest)
      continue
    }
    try {
      if (Test-IsReparsePoint $t) {
        [System.IO.Directory]::Delete([System.IO.Path]::GetFullPath($t), $false)
        Ok ((U '\u5df2\u79fb\u9664\u63d2\u4ef6\u94fe\u63a5\uff1a{0}') -f $t)
      } else {
        if (-not (Test-Path -LiteralPath $backupRoot)) {
          New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
        }
        Move-Item -LiteralPath $t -Destination $dest -Force
        Ok ((U '\u5df2\u9694\u79bb\u63d2\u4ef6\u76ee\u5f55\uff1a{0}') -f $dest)
      }
    } catch {
      Warn ((U '\u9694\u79bb\u5931\u8d25\uff08{0}\uff09\uff1a{1}') -f $_.Exception.Message, $t)
    }
  }
  if ($i -eq 0) { Ok (U '\u672a\u53d1\u73b0\u5df2\u5b89\u88c5\u7684\u63d2\u4ef6\u76ee\u5f55') }
}

if (-not $DshHome) {
  if ($env:DSH_HOME) {
    $DshHome = $env:DSH_HOME
  } else {
    foreach ($cand in @(
      $(if ($env:USERPROFILE) { Join-Path $env:USERPROFILE ".dsh" }),
      $(if ($env:APPDATA) { Join-Path $env:APPDATA "DeepSeek Harness\dsh-home" }),
      $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA "DeepSeek Harness\dsh-home" })
    )) {
      if ($cand -and (Test-Path -LiteralPath $cand)) { $DshHome = $cand; break }
    }
    if (-not $DshHome -and $env:USERPROFILE) { $DshHome = Join-Path $env:USERPROFILE ".dsh" }
  }
  if (-not $DshHome) { throw (U '\u65e0\u6cd5\u5b9a\u4f4d DSH_HOME\uff0c\u8bf7\u7528 -DshHome \u6307\u5b9a') }
}
if (-not (Test-Path -LiteralPath $DshHome)) {
  throw ((U 'DSH_HOME \u4e0d\u5b58\u5728\uff1a{0}') -f $DshHome)
}
$DshHome = (Resolve-Path -LiteralPath $DshHome).ProviderPath

try {
  Write-Host (U 'DSH \u539f\u7248\u6062\u590d\u5de5\u5177\uff08\u63d2\u4ef6\u5907\u4efd\u56de\u6eda\uff09') -ForegroundColor White
  Write-Host "DSH_HOME = $DshHome"
  if ($DryRun) { Write-Host (U '\u6a21\u5f0f\uff1aDRY-RUN\uff08\u4e0d\u4f1a\u4fee\u6539\u4efb\u4f55\u6587\u4ef6\uff09') -ForegroundColor Yellow }

  $running = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match "^(DeepSeek Harness|DSH Desktop)$" })
  if ($running.Count -gt 0) {
    if ($ForceClose -and -not $DryRun) {
      Step (U '\u7ed3\u675f\u6b63\u5728\u8fd0\u884c\u7684 DSH\uff08-ForceClose\uff09')
      $running | ForEach-Object { try { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue } catch {} }
      Start-Sleep -Milliseconds 800
      Ok ((U '\u5df2\u8bf7\u6c42\u7ed3\u675f {0} \u4e2a DSH \u8fdb\u7a0b') -f $running.Count)
    } elseif (-not $DryRun) {
      throw (U '\u68c0\u6d4b\u5230 DSH \u6b63\u5728\u8fd0\u884c\u3002\u8bf7\u5148\u5b8c\u5168\u9000\u51fa DSH \u518d\u8fd0\u884c\uff1b\u6216\u52a0 -ForceClose \u8ba9\u811a\u672c\u7ed3\u675f\u5b83\u3002')
    } else {
      Warn (U '\u68c0\u6d4b\u5230 DSH \u6b63\u5728\u8fd0\u884c\uff1b\u771f\u6b63\u6062\u590d\u524d\u9700\u8981\u5148\u9000\u51fa\uff08-ForceClose \u53ef\u81ea\u52a8\u7ed3\u675f\uff09')
    }
  }

  $installs = @(Get-ExistingInstallDirs)
  if ($installs.Count -eq 0) {
    throw (U '\u672a\u627e\u5230\u542b resources \u76ee\u5f55\u7684 DSH \u684c\u9762\u5b89\u88c5\u3002\u8bf7\u7528 -InstallDir \u6307\u5b9a\u5b89\u88c5\u76ee\u5f55\u3002')
  }
  $restored = 0
  foreach ($dir in $installs) {
    if (Restore-HostInstall $dir) { $restored++ }
  }
  if ($restored -eq 0) {
    throw (U '\u6ca1\u6709\u53ef\u4ece app.asar.bak \u6062\u590d\u7684\u5b89\u88c5\u76ee\u5f55\uff1b\u8bf7\u8fd0\u884c\u5b98\u65b9 DSH \u5b89\u88c5\u5305\u8986\u76d6\u5b89\u88c5\u3002')
  }

  if ($KeepPlugin) {
    Step (U '\u4fdd\u7559\u63d2\u4ef6\uff08-KeepPlugin\uff09')
    Warn (U '\u539f\u7248\u5bbf\u4e3b\u5df2\u6062\u590d\uff0c\u4f46\u63d2\u4ef6\u4ecd\u5728 profile \u4e2d\uff1b\u4e0b\u6b21\u542f\u52a8\u53ef\u80fd\u91cd\u65b0\u5e94\u7528\u8865\u4e01\u3002')
  } else {
    Step (U '\u9694\u79bb\u63d2\u4ef6\uff0c\u907f\u514d\u542f\u52a8\u65f6\u518d\u6b21\u5e94\u7528\u5bbf\u4e3b\u8865\u4e01')
    $profileDir = Join-Path $DshHome "profiles\$Profile"
    Remove-PluginFromProfileJson $profileDir
    Quarantine-PluginDirs
  }

  Write-Host ""
  if ($DryRun) {
    Write-Host (U 'DRY-RUN \u5b8c\u6210\uff1a\u4ee5\u4e0a\u4e3a\u5c06\u6267\u884c\u7684\u64cd\u4f5c\uff0c\u672a\u6539\u52a8\u6587\u4ef6\u3002') -ForegroundColor Yellow
  } else {
    Write-Host (U 'RECOVERY-OK\uff1a\u5df2\u5c1d\u8bd5\u6062\u590d\u539f\u7248 DSH \u5e76\u9694\u79bb\u63d2\u4ef6\u3002\u8bf7\u91cd\u65b0\u542f\u52a8 DSH\u3002') -ForegroundColor Green
    Write-Host (U '\u82e5\u4ecd\u65e0\u6cd5\u542f\u52a8\uff0c\u8bf7\u8fd0\u884c\u5b98\u65b9 DSH \u5b89\u88c5\u5305\u8986\u76d6\u5b89\u88c5\u7a0b\u5e8f\u6587\u4ef6\uff08\u4e0d\u4f1a\u5220\u9664 ~/.dsh \u7684\u4f1a\u8bdd\u4e0e\u51ed\u636e\uff09\u3002')
  }
  exit 0
} catch {
  Write-Host ""
  Write-Host ((U '[X] \u6062\u590d\u5931\u8d25\uff1a{0}') -f $_.Exception.Message) -ForegroundColor Red
  Write-Host ((U '    \u53ef\u6539\u7528\u5b98\u65b9 DSH \u5b89\u88c5\u5305\u8986\u76d6\u5b89\u88c5\u7a0b\u5e8f\u76ee\u5f55\uff1b\u7528\u6237\u4f1a\u8bdd\u4ecd\u5728 {0}\\sessions\u3002') -f $DshHome)
  exit 1
}
