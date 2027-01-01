# install.ps1 -- Install / Update / Rollback dsh-infinite-gen-n (Infinite Gen-N)
# Pure 7-bit ASCII (no UTF-8 BOM) so both `irm ... | iex` and `powershell -File install.ps1`
# work reliably across all Windows locales (CP936/CP950/CP1252/UTF-8) and PowerShell 5.1 / 7+.
#
# Usage:
#   .\install.ps1                                       # Install from local repo dir (or online if standalone)
#   .\install.ps1 -LocalZip .\dsh-infinite-gen-n.zip    # Offline install (.zip / .tgz / .tar.gz / folder)
#   .\install.ps1 -Profile web                          # Target specific profile (default: desktop)
#   .\install.ps1 -DryRun                               # Check without writing files
#   .\install.ps1 -ListBackups                          # List rollback snapshots
#   .\install.ps1 -Restore 20261230-120000              # Restore snapshot
#   .\install.ps1 -Doctor                               # Read-only installation health check
param(
  [string]$Profile = "desktop",
  [string]$DshHome = "",
  [string]$LocalZip = "",
  [string]$Version = "",
  [switch]$DryRun,
  [switch]$Force,
  [switch]$NoBackup,
  [switch]$ListBackups,
  [string]$Restore = "",
  [switch]$Doctor
)

$ErrorActionPreference = "Stop"
$Plugin = "dsh-infinite-gen-n"
$ScriptFilePath = $MyInvocation.MyCommand.Path

# Only pass single-quoted constant escape literals to U (never interpolated paths containing backslashes).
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
  $ex = New-Object System.Exception("GENN_ABORT:$code")
  throw $ex
}

function Get-Sha256([string]$filePath) {
  $sha = [System.Security.Cryptography.SHA256]::Create()
  $stream = [System.IO.File]::OpenRead($filePath)
  try {
    return ([System.BitConverter]::ToString($sha.ComputeHash($stream))).Replace("-", "").ToLowerInvariant()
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

function Remove-ReparsePointSafe([string]$targetPath) {
  if (-not (Test-IsReparsePoint $targetPath)) { return }
  $full = [System.IO.Path]::GetFullPath($targetPath)
  try {
    [System.IO.Directory]::Delete($full, $false)
    return
  } catch {}
  try {
    & cmd.exe /d /c "rmdir `"$full`"" 2>$null | Out-Null
  } catch {}
}

function Clear-ReadOnlyAttributes([string]$rootPath) {
  if (-not (Test-Path -LiteralPath $rootPath)) { return }
  try {
    $rootItem = Get-Item -LiteralPath $rootPath -Force -ErrorAction SilentlyContinue
    if ($rootItem -and ($rootItem.Attributes -band [System.IO.FileAttributes]::ReadOnly)) {
      $rootItem.Attributes = ($rootItem.Attributes -bxor [System.IO.FileAttributes]::ReadOnly)
    }
    Get-ChildItem -LiteralPath $rootPath -Recurse -Force -ErrorAction SilentlyContinue | ForEach-Object {
      try {
        if ($_.Attributes -band [System.IO.FileAttributes]::ReadOnly) {
          $_.Attributes = ($_.Attributes -bxor [System.IO.FileAttributes]::ReadOnly)
        }
      } catch {}
    }
  } catch {}
}

function Test-ExcludedRelPath([string]$rel) {
  $norm = $rel.Replace("/", "\").TrimStart("\")
  $first = ($norm -split "\\")[0].ToLowerInvariant()
  if ($first -in @(".git", "node_modules", ".github", "plugin-backups", ".workflow-lite")) { return $true }
  if ($norm -like "tools\ab-results*" -or $norm -like "tools\bench340-results*") { return $true }
  return $false
}

# Non-destructive verified sync: guards self-copy, unlinks junctions safely, retries locked writes, and cleans stale files.
function Sync-PluginTree([string]$source, [string]$destination) {
  # Use DirectoryInfo.FullName rather than Resolve-Path.ProviderPath so 8.3 short paths (e.g. ADMINI~1)
  # expand identically to Get-ChildItem FileInfo.FullName!
  $sourceRoot = (Get-Item -LiteralPath $source -Force).FullName.TrimEnd("\")
  $destFull = [System.IO.Path]::GetFullPath($destination).TrimEnd("\")
  if (Test-Path -LiteralPath $destFull) {
    try {
      if (-not (Test-IsReparsePoint $destFull)) {
        $destFull = (Get-Item -LiteralPath $destFull -Force).FullName.TrimEnd("\")
      }
    } catch {}
  }
  if ($sourceRoot.ToLowerInvariant() -eq $destFull.ToLowerInvariant()) {
    Ok ((U '\u6e90\u76ee\u5f55\u5373\u76ee\u6807\u76ee\u5f55\uff0c\u8df3\u8fc7\u81ea\u62f7\u8d1d\uff1a{0}') -f $destFull)
    return
  }
  if (Test-IsReparsePoint $destFull) {
    Remove-ReparsePointSafe $destFull
  }
  if (-not (Test-Path -LiteralPath $destFull)) {
    New-Item -ItemType Directory -Force -Path $destFull | Out-Null
  }
  $destFull = (Get-Item -LiteralPath $destFull -Force).FullName.TrimEnd("\")

  $copiedSet = @{}
  $files = Get-ChildItem -LiteralPath $sourceRoot -Recurse -File -Force
  foreach ($file in $files) {
    $relative = $file.FullName.Substring($sourceRoot.Length).TrimStart("\")
    if (Test-ExcludedRelPath $relative) { continue }
    $copiedSet[$relative.ToLowerInvariant()] = $true
    $target = Join-Path $destFull $relative
    $parent = Split-Path -Parent $target
    if (-not (Test-Path -LiteralPath $parent)) {
      New-Item -ItemType Directory -Force -Path $parent | Out-Null
    }
    $expectedHash = Get-Sha256 $file.FullName
    if (Test-Path -LiteralPath $target) {
      try {
        if (-not (Test-IsReparsePoint $target) -and ((Get-Sha256 $target) -eq $expectedHash)) {
          continue
        }
      } catch {}
    }
    $okCopy = $false
    $lastErr = ""
    for ($attempt = 1; $attempt -le 5; $attempt++) {
      try {
        if (Test-Path -LiteralPath $target) {
          $tItem = Get-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue
          if ($tItem -and ($tItem.Attributes -band [System.IO.FileAttributes]::ReadOnly)) {
            $tItem.Attributes = ($tItem.Attributes -bxor [System.IO.FileAttributes]::ReadOnly)
          }
        }
        Copy-Item -LiteralPath $file.FullName -Destination $target -Force
        if ((Get-Sha256 $target) -eq $expectedHash) {
          $okCopy = $true
          break
        }
        $lastErr = "SHA256 mismatch"
      } catch {
        $lastErr = $_.Exception.Message
      }
      Start-Sleep -Milliseconds (120 * $attempt)
    }
    if (-not $okCopy) {
      Die ((U '\u590d\u5236\u6821\u9a8c\u5931\u8d25\uff08\u8bf7\u5148\u9000\u51fa DeepSeek Harness \u540e\u91cd\u8bd5\uff09\uff1a{0} ({1})') -f $relative, $lastErr)
    }
  }

  # Clean obsolete files in destination without aborting if an unrelated file is transiently held.
  try {
    $existing = Get-ChildItem -LiteralPath $destFull -Recurse -File -Force -ErrorAction SilentlyContinue
    foreach ($ef in $existing) {
      $relExisting = $ef.FullName.Substring($destFull.Length).TrimStart("\")
      if (-not $copiedSet.ContainsKey($relExisting.ToLowerInvariant())) {
        try {
          if ($ef.Attributes -band [System.IO.FileAttributes]::ReadOnly) {
            $ef.Attributes = ($ef.Attributes -bxor [System.IO.FileAttributes]::ReadOnly)
          }
          Remove-Item -LiteralPath $ef.FullName -Force -ErrorAction SilentlyContinue
        } catch {}
      }
    }
  } catch {}
}

function Find-DshInstallRoots {
  $roots = @()
  if ($env:DSH_DESKTOP_INSTALL) { $roots += $env:DSH_DESKTOP_INSTALL }
  if ($env:LOCALAPPDATA) {
    $roots += (Join-Path $env:LOCALAPPDATA "Programs\DeepSeek Harness")
    $roots += (Join-Path $env:LOCALAPPDATA "Programs\DSH Desktop")
    $roots += (Join-Path $env:LOCALAPPDATA "DeepSeek Harness")
  }
  if ($env:ProgramFiles) {
    $roots += (Join-Path $env:ProgramFiles "DeepSeek Harness")
    $roots += (Join-Path $env:ProgramFiles "DSH Desktop")
    $roots += (Join-Path $env:ProgramFiles "deepseek")
  }
  $pf86 = [Environment]::GetEnvironmentVariable("ProgramFiles(x86)")
  if ($pf86) {
    $roots += (Join-Path $pf86 "DeepSeek Harness")
    $roots += (Join-Path $pf86 "DSH Desktop")
    $roots += (Join-Path $pf86 "deepseek")
  }
  foreach ($d in @("C:", "D:", "E:", "F:")) {
    foreach ($sub in @(
      "Program Files\DeepSeek Harness",
      "Program Files\DSH Desktop",
      "Program Files\deepseek",
      "Program Files (x86)\DeepSeek Harness",
      "Program Files (x86)\deepseek",
      "DeepSeek Harness"
    )) {
      $p = "$d\$sub"
      if (Test-Path -LiteralPath $p) { $roots += $p }
    }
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
  try {
    Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Name -match "DeepSeek|DSH" } | ForEach-Object {
      try { if ($_.Path) { $roots += (Split-Path -Parent $_.Path) } } catch {}
    }
  } catch {}
  $seen = @{}
  $unique = @()
  foreach ($r in $roots) {
    if (-not $r) { continue }
    try {
      $full = [System.IO.Path]::GetFullPath($r).TrimEnd("\")
      $k = $full.ToLowerInvariant()
      if (-not $seen.ContainsKey($k) -and (Test-Path -LiteralPath $full)) {
        $seen[$k] = $true
        $unique += $full
      }
    } catch {}
  }
  return $unique
}

# Never return a .ps1 shim: under default Windows ExecutionPolicy Restricted, invoking pnpm.ps1 / dsh.ps1 throws PSSecurityException.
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
    $legacyDep = Join-Path $DshHome "runtime\primary-runtime\dependencies"
    if (Test-Path -LiteralPath $legacyDep) { $dirs += $legacyDep }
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
  $sysNode = Resolve-SafeExecutable "node"
  if ($sysNode) { return $sysNode }
  foreach ($cand in @(
    $(if ($env:ProgramFiles) { Join-Path $env:ProgramFiles "nodejs\node.exe" }),
    $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA "Programs\nodejs\node.exe" })
  )) {
    if ($cand -and (Test-Path -LiteralPath $cand)) { return $cand }
  }
  return $null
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
      if (Test-Path -LiteralPath $candPnpm) {
        return @{ File = $nodeBin; Prefix = @($candPnpm) }
      }
    }
  }
  $safePnpm = Resolve-SafeExecutable "pnpm"
  if ($safePnpm) { return @{ File = $safePnpm; Prefix = @() } }
  foreach ($pbin in @(
    $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA "pnpm\pnpm.exe" }),
    $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA "pnpm\pnpm.cmd" }),
    $(if ($env:APPDATA) { Join-Path $env:APPDATA "npm\pnpm.cmd" }),
    $(if ($env:APPDATA) { Join-Path $env:APPDATA "npm\pnpm.exe" }),
    $(if ($env:USERPROFILE) { Join-Path $env:USERPROFILE ".local\share\pnpm\pnpm.exe" })
  )) {
    if ($pbin -and (Test-Path -LiteralPath $pbin)) {
      return @{ File = $pbin; Prefix = @() }
    }
  }
  $nodeExe = Get-NodeBinary
  if ($nodeExe -and $env:APPDATA) {
    foreach ($jsRel in @("npm\node_modules\pnpm\bin\pnpm.cjs", "npm\node_modules\pnpm\bin\pnpm.mjs")) {
      $pjs = Join-Path $env:APPDATA $jsRel
      if (Test-Path -LiteralPath $pjs) {
        return @{ File = $nodeExe; Prefix = @($pjs) }
      }
    }
  }
  $safeCorepack = Resolve-SafeExecutable "corepack"
  if ($safeCorepack) { return @{ File = $safeCorepack; Prefix = @("pnpm") } }
  return $null
}

function Get-DshCommand {
  $safeDsh = Resolve-SafeExecutable "dsh"
  if ($safeDsh) { return @{ File = $safeDsh; Prefix = @() } }
  if ($env:DSH_NODE_EXECUTABLE -and $env:DSH_INSTALL_DIR) {
    $binJs = Join-Path $env:DSH_INSTALL_DIR "lib\bin.js"
    if (Test-Path -LiteralPath $binJs) {
      return @{ File = $env:DSH_NODE_EXECUTABLE; Prefix = @($binJs) }
    }
  }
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

# Safely ensures profile package.json exists and registers dependencies[Plugin] + dsh.profile.bundles (preserving JSON array type).
function Update-ProfilePackageJson([string]$targetProfileDir, [string]$depSpec, [switch]$SetDependency) {
  if (-not (Test-Path -LiteralPath $targetProfileDir)) {
    New-Item -ItemType Directory -Force -Path $targetProfileDir | Out-Null
  }
  $pj = Join-Path $targetProfileDir "package.json"
  if (-not (Test-Path -LiteralPath $pj)) {
    $initJson = "{`n  `"name`": `"dsh-profile-$($Profile.ToLowerInvariant())`",`n  `"private`": true,`n  `"dependencies`": {},`n  `"dsh`": {`n    `"profile`": {`n      `"bundles`": []`n    }`n  }`n}`n"
    [System.IO.File]::WriteAllText($pj, $initJson, (New-Object System.Text.UTF8Encoding($false)))
  }

  $nodeBin = Get-NodeBinary
  if ($nodeBin) {
    $setDepFlag = if ($SetDependency) { "1" } else { "0" }
    $js = "const fs=require('node:fs');const [f,p,spec,setDep]=process.argv.slice(1);const j=JSON.parse(fs.readFileSync(f,'utf8'));if(!j.dependencies||typeof j.dependencies!=='object')j.dependencies={};if(setDep==='1'||!j.dependencies[p])j.dependencies[p]=spec;if(!j.dsh||typeof j.dsh!=='object')j.dsh={};if(!j.dsh.profile||typeof j.dsh.profile!=='object')j.dsh.profile={};const b=Array.isArray(j.dsh.profile.bundles)?j.dsh.profile.bundles:(typeof j.dsh.profile.bundles==='string'&&j.dsh.profile.bundles?[j.dsh.profile.bundles]:[]);if(!b.includes(p))b.push(p);j.dsh.profile.bundles=b;const tmp=f+'.genn.tmp';fs.writeFileSync(tmp,JSON.stringify(j,null,2)+'\n');fs.renameSync(tmp,f);"
    $res = Invoke-NativeQuiet $nodeBin @("-e", $js, $pj, $Plugin, $depSpec, $setDepFlag)
    if ($res.Code -eq 0) { return }
  }

  $raw = [System.IO.File]::ReadAllText($pj, [System.Text.Encoding]::UTF8)
  $json = $raw | ConvertFrom-Json
  if (-not ($json.PSObject.Properties.Name -contains "dependencies") -or $null -eq $json.dependencies) {
    $json | Add-Member -NotePropertyName "dependencies" -NotePropertyValue ([pscustomobject]@{}) -Force
  }
  $hasDep = $json.dependencies.PSObject.Properties.Name -contains $Plugin
  if ($SetDependency -or (-not $hasDep)) {
    $json.dependencies | Add-Member -NotePropertyName $Plugin -NotePropertyValue $depSpec -Force
  }
  if (-not ($json.PSObject.Properties.Name -contains "dsh") -or $null -eq $json.dsh) {
    $json | Add-Member -NotePropertyName "dsh" -NotePropertyValue ([pscustomobject]@{}) -Force
  }
  if (-not ($json.dsh.PSObject.Properties.Name -contains "profile") -or $null -eq $json.dsh.profile) {
    $json.dsh | Add-Member -NotePropertyName "profile" -NotePropertyValue ([pscustomobject]@{}) -Force
  }
  $bundles = @()
  if (($json.dsh.profile.PSObject.Properties.Name -contains "bundles") -and $null -ne $json.dsh.profile.bundles) {
    $bundles = @($json.dsh.profile.bundles | Where-Object { $_ })
  }
  if ($bundles -notcontains $Plugin) { $bundles += $Plugin }
  $json.dsh.profile | Add-Member -NotePropertyName "bundles" -NotePropertyValue ([object[]]$bundles) -Force
  $serialized = ($json | ConvertTo-Json -Depth 30)
  # Guard against any PS serializer unwrapping a 1-element bundles array into a string.
  $serialized = [regex]::Replace($serialized, '("bundles"\s*:\s*)"([^"\\]+)"', '$1[ "$2" ]')
  $tmpFile = "$pj.genn.tmp"
  [System.IO.File]::WriteAllText($tmpFile, ($serialized + "`n"), (New-Object System.Text.UTF8Encoding($false)))
  Move-Item -LiteralPath $tmpFile -Destination $pj -Force
}

# Attempts official package-manager registration first; automatically degrades to zero-dependency direct registration.
function Register-PluginInProfile([string]$targetPluginDir) {
  $relSpec = "file:../../plugins/$Plugin"
  $usedPkgMgr = $false

  if ($Profile.ToLowerInvariant() -eq "desktop") {
    $pnpmCmd = Get-DshBundledPnpm
    if ($null -ne $pnpmCmd) {
      $pnpmArgs = @($pnpmCmd.Prefix) + @("add", "--force", "--ignore-workspace-root-check", $relSpec)
      $res = Invoke-NativeQuiet $pnpmCmd.File $pnpmArgs $profileDir
      if ($res.Code -eq 0) {
        $usedPkgMgr = $true
        Ok ((U '\u5df2\u901a\u8fc7 pnpm \u540c\u6b65 profile \u4f9d\u8d56\u4e0e\u9501\u6587\u4ef6'))
      } else {
        $shortMsg = ($res.Output -replace "\r?\n", " ").Trim()
        if ($shortMsg.Length -gt 220) { $shortMsg = $shortMsg.Substring(0, 220) + "..." }
        Warn ((U 'pnpm add \u672a\u6210\u529f\uff08exit {0}: {1}\uff09\uff0c\u5df2\u81ea\u52a8\u5207\u6362\u4e3a\u5185\u7f6e\u96f6\u4f9d\u8d56\u76f4\u88c5\u6a21\u5f0f') -f $res.Code, $shortMsg)
      }
    } else {
      Warn ((U '\u672a\u68c0\u6d4b\u5230\u53ef\u7528 pnpm\uff0c\u5df2\u81ea\u52a8\u5207\u6362\u4e3a\u5185\u7f6e\u96f6\u4f9d\u8d56\u76f4\u88c5\u6a21\u5f0f'))
    }
  } else {
    $dshCmd = Get-DshCommand
    if ($null -ne $dshCmd) {
      $oldEnvHome = $env:DSH_HOME
      $env:DSH_HOME = $DshHome
      try {
        $dshArgs = @($dshCmd.Prefix) + @("plugin", "--profile", $Profile, "add", $targetPluginDir)
        $res = Invoke-NativeQuiet $dshCmd.File $dshArgs
        if ($res.Code -eq 0) {
          $usedPkgMgr = $true
          Ok ((U '\u5df2\u901a\u8fc7 dsh plugin add \u767b\u8bb0\u5230 profile "{0}"') -f $Profile)
        } else {
          Warn ((U 'dsh plugin add \u672a\u6210\u529f\uff08exit {0}\uff09\uff0c\u5df2\u81ea\u52a8\u5207\u6362\u4e3a\u5185\u7f6e\u96f6\u4f9d\u8d56\u76f4\u88c5\u6a21\u5f0f') -f $res.Code)
        }
      } finally {
        if ($null -eq $oldEnvHome) { Remove-Item Env:DSH_HOME -ErrorAction SilentlyContinue }
        else { $env:DSH_HOME = $oldEnvHome }
      }
    } else {
      $pnpmCmd = Get-DshBundledPnpm
      if ($null -ne $pnpmCmd) {
        $pnpmArgs = @($pnpmCmd.Prefix) + @("add", "--force", "--ignore-workspace-root-check", $relSpec)
        $res = Invoke-NativeQuiet $pnpmCmd.File $pnpmArgs $profileDir
        if ($res.Code -eq 0) { $usedPkgMgr = $true }
      }
      if (-not $usedPkgMgr) {
        Warn ((U '\u672a\u68c0\u6d4b\u5230 dsh/pnpm \u547d\u4ee4\uff0c\u5df2\u81ea\u52a8\u5207\u6362\u4e3a\u5185\u7f6e\u96f6\u4f9d\u8d56\u76f4\u88c5\u6a21\u5f0f'))
      }
    }
  }

  Update-ProfilePackageJson -targetProfileDir $profileDir -depSpec $relSpec -SetDependency:(-not $usedPkgMgr)
}

function Sync-AgentsMd([string]$pluginRoot) {
  $helper = Join-Path $pluginRoot "lib\host-patch\agents-md.js"
  if (-not (Test-Path -LiteralPath $helper)) { return }
  $nodeBin = Get-NodeBinary
  if (-not $nodeBin) {
    Warn ((U '\u672a\u627e\u5230 node\uff0c\u8df3\u8fc7\u81ea\u52a8\u540c\u6b65 AGENTS.md\uff08\u6253\u5f00 DSH \u70b9\u51fb\u300c\u4e00\u952e\u7834\u7532\u300d\u4f1a\u81ea\u52a8\u540c\u6b65\uff09'))
    return
  }
  $res = Invoke-NativeQuiet $nodeBin @($helper, "sync", $DshHome)
  if ($res.Code -eq 0) {
    Ok ((U '\u5df2\u540c\u6b65\u5168\u5c40\u6307\u4ee4\u6587\u4ef6\uff1a{0}\\AGENTS.md') -f $DshHome)
  } else {
    Warn ((U '\u540c\u6b65 AGENTS.md \u5931\u8d25\uff08\u4e0d\u5f71\u54cd\u4e3b\u5b89\u88c5\uff0c\u70b9\u51fb\u300c\u4e00\u952e\u7834\u7532\u300d\u4f1a\u91cd\u8bd5\uff09'))
  }
}

function Resolve-OrInitDshHome([bool]$AllowInit) {
  if ($DshHome) {
    if (-not (Test-Path -LiteralPath $DshHome)) {
      Die ((U 'DSH_HOME \u4e0d\u5b58\u5728\uff1a{0}\uff08\u8bf7\u68c0\u67e5 -DshHome \u8def\u5f84\uff09') -f $DshHome)
    }
    return (Resolve-Path -LiteralPath $DshHome).ProviderPath
  }
  if ($env:DSH_HOME -and (Test-Path -LiteralPath $env:DSH_HOME)) {
    return (Resolve-Path -LiteralPath $env:DSH_HOME).ProviderPath
  }
  $candidates = @()
  if ($env:USERPROFILE) { $candidates += (Join-Path $env:USERPROFILE ".dsh") }
  $homeProfile = [Environment]::GetFolderPath("UserProfile")
  if ($homeProfile) { $candidates += (Join-Path $homeProfile ".dsh") }
  if ($env:APPDATA) { $candidates += (Join-Path $env:APPDATA "DeepSeek Harness\dsh-home") }
  if ($env:LOCALAPPDATA) { $candidates += (Join-Path $env:LOCALAPPDATA "DeepSeek Harness\dsh-home") }
  foreach ($cand in $candidates) {
    if ($cand -and (Test-Path -LiteralPath $cand)) {
      return (Resolve-Path -LiteralPath $cand).ProviderPath
    }
  }
  if ($AllowInit -and $candidates.Count -gt 0 -and (@(Find-DshInstallRoots).Count -gt 0)) {
    $initHome = $candidates[0]
    if (-not $DryRun) {
      New-Item -ItemType Directory -Force -Path $initHome | Out-Null
    }
    Warn ((U '\u68c0\u6d4b\u5230 DeepSeek Harness \u5c1a\u672a\u9996\u6b21\u751f\u6210\u7528\u6237\u76ee\u5f55\uff0c\u5df2\u81ea\u52a8\u521d\u59cb\u5316\uff1a{0}') -f $initHome)
    return [System.IO.Path]::GetFullPath($initHome)
  }
  $hintPath = if ($candidates.Count -gt 0) { $candidates[0] } else { "%USERPROFILE%\.dsh" }
  Die ((U 'DSH_HOME \u4e0d\u5b58\u5728\uff1a{0}\uff08\u8bf7\u5148\u5b89\u88c5\u5e76\u81f3\u5c11\u542f\u52a8\u4e00\u6b21 DeepSeek Harness\uff0c\u6216\u7528 -DshHome \u6307\u5b9a\uff09') -f $hintPath)
}

function Get-TarNullTerminatedUtf8([byte[]]$buf, [int]$start, [int]$maxLen) {
  $end = $start
  $limit = $start + $maxLen
  while ($end -lt $limit -and $buf[$end] -ne 0) { $end++ }
  if ($end -le $start) { return "" }
  return [System.Text.Encoding]::UTF8.GetString($buf, $start, ($end - $start))
}

# Pure .NET GZip + USTAR/PAX/LongLink tar extractor: avoids Windows System32\tar.exe crashing (0xC0000005)
# on UTF-8 CJK filenames when running under en-US / CP1252 / CP437 system locales.
function Expand-TgzArchiveDotNet([string]$archivePath, [string]$destDir) {
  $ms = New-Object System.IO.MemoryStream
  $fs = [System.IO.File]::OpenRead($archivePath)
  try {
    $gz = New-Object System.IO.Compression.GZipStream($fs, [System.IO.Compression.CompressionMode]::Decompress)
    try { $gz.CopyTo($ms) } finally { $gz.Dispose() }
  } finally {
    $fs.Dispose()
  }
  $tar = $ms.ToArray()
  $ms.Dispose()

  $destRoot = [System.IO.Path]::GetFullPath($destDir).TrimEnd("\")
  if (-not (Test-Path -LiteralPath $destRoot)) {
    New-Item -ItemType Directory -Force -Path $destRoot | Out-Null
  }

  $offset = 0
  $paxPath = ""
  $longLink = ""
  while (($offset + 512) -le $tar.Length) {
    $allZero = $true
    for ($i = 0; $i -lt 512; $i++) {
      if ($tar[$offset + $i] -ne 0) { $allZero = $false; break }
    }
    if ($allZero) { $offset += 512; continue }

    $sizeRaw = (Get-TarNullTerminatedUtf8 $tar ($offset + 124) 12).Trim()
    $size = if ($sizeRaw) { [Convert]::ToInt64($sizeRaw, 8) } else { 0L }
    $typeByte = $tar[$offset + 156]
    $typeChar = if ($typeByte -eq 0) { "0" } else { [string][char]$typeByte }
    $dataStart = $offset + 512
    $blocks = [int][Math]::Ceiling([double]$size / 512.0)
    $offset = $dataStart + ($blocks * 512)

    if ($typeChar -eq "x" -or $typeChar -eq "g") {
      $bPos = $dataStart
      $bEnd = $dataStart + [int]$size
      while ($bPos -lt $bEnd) {
        $sp = $bPos
        while ($sp -lt $bEnd -and $tar[$sp] -ne 0x20) { $sp++ }
        if ($sp -ge $bEnd) { break }
        $lenStr = [System.Text.Encoding]::ASCII.GetString($tar, $bPos, ($sp - $bPos))
        $recLen = 0
        if (-not [int]::TryParse($lenStr, [ref]$recLen) -or $recLen -le ($sp - $bPos + 1) -or ($bPos + $recLen) -gt $bEnd) { break }
        $body = [System.Text.Encoding]::UTF8.GetString($tar, ($sp + 1), ($recLen - ($sp - $bPos) - 2))
        $eq = $body.IndexOf("=")
        if ($typeChar -eq "x" -and $eq -gt 0 -and $body.Substring(0, $eq) -eq "path") {
          $paxPath = $body.Substring($eq + 1)
        }
        $bPos += $recLen
      }
      continue
    }
    if ($typeChar -eq "L") {
      $longLink = ([System.Text.Encoding]::UTF8.GetString($tar, $dataStart, [int]$size)).TrimEnd([char]0)
      continue
    }

    $name = Get-TarNullTerminatedUtf8 $tar ($dataStart - 512) 100
    $prefix = Get-TarNullTerminatedUtf8 $tar ($dataStart - 512 + 345) 155
    $fullName = if ($paxPath) { $paxPath } elseif ($longLink) { $longLink } elseif ($prefix) { "$prefix/$name" } else { $name }
    $paxPath = ""
    $longLink = ""

    if ($typeChar -ne "0") { continue }
    $norm = $fullName.Replace("\", "/").TrimStart("/")
    if (-not $norm -or $norm.EndsWith("/")) { continue }
    $outPath = [System.IO.Path]::GetFullPath((Join-Path $destRoot ($norm.Replace("/", "\"))))
    if (-not $outPath.StartsWith(($destRoot + "\"), [System.StringComparison]::OrdinalIgnoreCase)) {
      Die ((U '\u5b89\u88c5\u5305\u5305\u542b\u8d8a\u754c\u8def\u5f84\uff1a{0}') -f $fullName)
    }
    $outParent = Split-Path -Parent $outPath
    if (-not (Test-Path -LiteralPath $outParent)) {
      New-Item -ItemType Directory -Force -Path $outParent | Out-Null
    }
    $outFs = [System.IO.File]::Create($outPath)
    try {
      if ($size -gt 0) { $outFs.Write($tar, $dataStart, [int]$size) }
    } finally {
      $outFs.Dispose()
    }
  }
}

function Expand-PluginArchive([string]$archivePath, [string]$destDir) {
  $lower = $archivePath.ToLowerInvariant()
  if ($lower.EndsWith(".tgz") -or $lower.EndsWith(".tar.gz")) {
    try {
      Expand-TgzArchiveDotNet $archivePath $destDir
      return
    } catch {
      Die ((U '\u89e3\u538b .tgz \u5931\u8d25\uff1a{0} ({1})') -f $archivePath, $_.Exception.Message)
    }
  }
  try {
    Add-Type -AssemblyName System.IO.Compression.FileSystem -ErrorAction Stop
    [System.IO.Compression.ZipFile]::ExtractToDirectory($archivePath, $destDir)
    return
  } catch {
    # Fallback to Expand-Archive if ZipFile throws (e.g. existing files)
    try {
      Expand-Archive -LiteralPath $archivePath -DestinationPath $destDir -Force
      return
    } catch {
      Die ((U '\u89e3\u538b .zip \u5931\u8d25\uff1a{0} ({1})') -f $archivePath, $_.Exception.Message)
    }
  }
}

function Download-PluginArchive([string]$repo, [string]$reqVersion, [string]$workTmp) {
  try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}
  $urls = @()
  if ($reqVersion) {
    $cleanVer = $reqVersion.Trim().TrimStart("v", "V")
    $urls += "https://github.com/$repo/releases/download/v$cleanVer/$Plugin-$cleanVer.zip"
    $urls += "https://github.com/$repo/releases/download/v$cleanVer/$Plugin-$cleanVer.tgz"
  } else {
    # Try resolving latest release tag redirect first so users get a tested release package.
    try {
      $req = [System.Net.HttpWebRequest]::Create("https://github.com/$repo/releases/latest")
      $req.Method = "HEAD"
      $req.AllowAutoRedirect = $false
      $req.Timeout = 10000
      $req.UserAgent = "$Plugin-installer"
      $resp = $req.GetResponse()
      $loc = [string]$resp.Headers["Location"]
      $resp.Close()
      if ($loc -match "/releases/tag/v(\d+\.\d+\.\d+)") {
        $latVer = $Matches[1]
        $urls += "https://github.com/$repo/releases/download/v$latVer/$Plugin-$latVer.zip"
      }
    } catch {}
    $urls += "https://github.com/$repo/archive/refs/heads/main.zip"
  }

  $lastErr = ""
  foreach ($u in $urls) {
    $ext = if ($u.EndsWith(".tgz")) { ".tgz" } else { ".zip" }
    $outFile = Join-Path $workTmp ("$Plugin-download" + $ext)
    Step ((U '\u6b63\u5728\u4ece GitHub \u4e0b\u8f7d\uff1a{0}') -f $u)
    try {
      Invoke-WebRequest -Uri $u -OutFile $outFile -UseBasicParsing -TimeoutSec 60
      if ((Test-Path -LiteralPath $outFile) -and ((Get-Item -LiteralPath $outFile).Length -gt 1024)) {
        Ok ((U '\u4e0b\u8f7d\u5b8c\u6210'))
        return $outFile
      }
    } catch {
      $lastErr = $_.Exception.Message
      Warn ((U '\u4e0b\u8f7d\u672a\u6210\u529f\uff0c\u5c1d\u8bd5\u5907\u7528\u5730\u5740\uff1a{0}') -f $lastErr)
    }
  }
  Die ((U '\u4ece GitHub \u4e0b\u8f7d\u5b89\u88c5\u5305\u5931\u8d25\uff1a{0}\uff08\u53ef\u624b\u52a8\u4e0b\u8f7d Release .zip/.tgz \u540e\u7528 -LocalZip \u79bb\u7ebf\u5b89\u88c5\uff09') -f $lastErr)
}

function Install-FromDir([string]$srcDir) {
  $srcPj = Join-Path $srcDir "package.json"
  if (-not (Test-Path -LiteralPath $srcPj)) {
    Die ((U '\u6e90\u76ee\u5f55\u7f3a\u5c11 package.json\uff1a{0}') -f $srcDir)
  }
  $ver = (Get-Content -LiteralPath $srcPj -Raw -Encoding UTF8 | ConvertFrom-Json).version
  if (-not $ver) {
    Die ((U '\u6e90\u76ee\u5f55 package.json \u7f3a\u5c11 version \u5b57\u6bb5\uff1a{0}') -f $srcDir)
  }
  $srcSha = Get-Sha256 (Join-Path $srcDir "index.js")

  $cur = ""
  $curPj = Join-Path $pluginDir "package.json"
  if (Test-Path -LiteralPath $curPj) {
    try { $cur = (Get-Content -LiteralPath $curPj -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch {}
  }
  $registered = $false
  $profilePj = Join-Path $profileDir "package.json"
  $installedDir = Join-Path $profileDir "node_modules\$Plugin"
  if ((Test-Path -LiteralPath $profilePj) -and (Test-Path -LiteralPath (Join-Path $installedDir "package.json"))) {
    try {
      $profileJson = Get-Content -LiteralPath $profilePj -Raw -Encoding UTF8 | ConvertFrom-Json
      $registered = (@($profileJson.dsh.profile.bundles) -contains $Plugin)
    } catch {}
  }
  $curLabel = if ($cur) { "v$cur" } else { (U '\u672a\u5b89\u88c5') }
  Step ((U '\u5b89\u88c5 v{0}\uff08\u5f53\u524d {1}\uff09') -f $ver, $curLabel)
  if ($cur -eq $ver -and $registered -and -not $Force) {
    Ok ((U '\u5df2\u662f\u6700\u65b0 v{0} \u4e14 profile \u5df2\u767b\u8bb0\uff0c\u8df3\u8fc7\uff08\u8981\u5f3a\u5236\u8986\u76d6\u8bf7\u52a0 -Force\uff09') -f $ver)
    return
  }

  $running = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match "^(DeepSeek Harness|DSH Desktop)$" })
  if ($running.Count -gt 0) {
    Warn ((U '\u68c0\u6d4b\u5230 DeepSeek Harness \u6b63\u5728\u8fd0\u884c\uff1b\u5b89\u88c5\u5b8c\u6210\u540e\u8bf7\u5b8c\u5168\u91cd\u542f\u4e00\u6b21\u5e94\u7528\u4ee5\u751f\u6548'))
  }

  if (-not $NoBackup -and -not $DryRun) {
    $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
    $bdir = Join-Path $backupRoot $stamp
    foreach ($t in $targets) {
      if (Test-Path -LiteralPath $t) {
        $rel = if ($t -like "*\plugins\*") { "plugins" } elseif ($t -like "*\profiles\*") { "profile-node_modules" } else { "node_modules" }
        $dest = Join-Path $bdir (Join-Path $rel $Plugin)
        Sync-PluginTree $t $dest
      }
    }
    if (Test-Path -LiteralPath $bdir) {
      Ok ((U '\u5df2\u5907\u4efd\u5230 plugin-backups\\{0}') -f $stamp)
    }
  }

  if ($DryRun) {
    Ok ((U 'DRY-RUN\uff1a\u5c06\u5199\u5165 {0} \u5e76\u767b\u8bb0\u5230 profile "{1}"\uff0c\u672a\u843d\u76d8') -f $pluginDir, $Profile)
    return
  }

  if (-not (Test-Path -LiteralPath $profileDir)) {
    New-Item -ItemType Directory -Force -Path $profileDir | Out-Null
  }
  Update-ProfilePackageJson -targetProfileDir $profileDir -depSpec "file:../../plugins/$Plugin"

  Sync-PluginTree $srcDir $pluginDir
  $v = (Get-Content -LiteralPath (Join-Path $pluginDir "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).version
  $s = Get-Sha256 (Join-Path $pluginDir "index.js")
  if ($v -ne $ver) {
    Die ((U '\u56de\u8bfb\u5931\u8d25\uff1a{0} \u7684\u7248\u672c\u662f v{1}\uff0c\u671f\u671b v{2}') -f $pluginDir, $v, $ver)
  }
  if ($s -ne $srcSha) {
    Die ((U '\u56de\u8bfb\u5931\u8d25\uff1a{0} \u7684 index.js \u54c8\u5e0c\u4e0d\u4e00\u81f4') -f $pluginDir)
  }
  Ok ((U '\u63d2\u4ef6\u76ee\u5f55\u56de\u8bfb\u4e00\u81f4\uff08v{0} / index.js {1}...\uff09') -f $ver, $srcSha.Substring(0, 12))

  Register-PluginInProfile $pluginDir

  $profileJson = Get-Content -LiteralPath $profilePj -Raw -Encoding UTF8 | ConvertFrom-Json
  if (@($profileJson.dsh.profile.bundles) -notcontains $Plugin) {
    Die ((U '\u767b\u8bb0\u540e profile \u7684 dsh.profile.bundles \u4ecd\u6ca1\u6709 {0}') -f $Plugin)
  }

  $requiredFiles = @(
    "package.json",
    "index.js",
    "client.js",
    "lib\host-patch\core.js",
    "lib\host-patch\desktop.js",
    "prompts\N2.md",
    "spoof-engine\index.js",
    "knowledge\index.json",
    "specialists\roster.json"
  )

  # Compare resolved realpath as well as file hashes: pnpm often links node_modules\dsh-infinite-gen-n
  # to a stale .pnpm store directory rather than $pluginDir!
  $needSyncInstalled = $false
  if (-not (Test-Path -LiteralPath (Join-Path $installedDir "package.json"))) {
    $needSyncInstalled = $true
  } else {
    foreach ($relCheck in $requiredFiles) {
      $srcF = Join-Path $pluginDir $relCheck
      $dstF = Join-Path $installedDir $relCheck
      if (-not (Test-Path -LiteralPath $dstF) -or ((Get-Sha256 $srcF) -ne (Get-Sha256 $dstF))) {
        $needSyncInstalled = $true
        break
      }
    }
  }

  if ($needSyncInstalled) {
    if (Test-IsReparsePoint $installedDir) {
      Remove-ReparsePointSafe $installedDir
    }
    Sync-PluginTree $pluginDir $installedDir
    Ok ((U '\u5df2\u540c\u6b65\u5e76\u6821\u9a8c profile node_modules\\{0}') -f $Plugin)
  }

  foreach ($relNeed in $requiredFiles) {
    if (-not (Test-Path -LiteralPath (Join-Path $installedDir $relNeed))) {
      Die ((U '\u5b89\u88c5\u4e0d\u5b8c\u6574\uff1aprofile node_modules\\{0} \u7f3a\u5c11 {1}') -f $Plugin, $relNeed)
    }
  }
  if (((Get-Sha256 (Join-Path $pluginDir "index.js")) -ne (Get-Sha256 (Join-Path $installedDir "index.js"))) -or
      ((Get-Sha256 (Join-Path $pluginDir "client.js")) -ne (Get-Sha256 (Join-Path $installedDir "client.js")))) {
    Die ((U '\u6821\u9a8c\u5931\u8d25\uff1aprofile node_modules\\{0} \u4e2d\u7684\u6587\u4ef6\u4e0e\u6e90\u7801\u54c8\u5e0c\u4e0d\u4e00\u81f4') -f $Plugin)
  }

  Ok ((U 'profile \u5df2\u767b\u8bb0\uff1adsh.profile.bundles + node_modules\uff08\u542b lib/host-patch \u4e0e prompts\uff0c\u54c8\u5e0c\u4e00\u81f4\uff09'))
  Sync-AgentsMd $pluginDir
  Write-Host ""
  $wasVer = if ($cur) { $cur } else { "none" }
  Write-Host "INSTALL-OK v$ver (was v$wasVer)" -ForegroundColor Green
  Write-Host (U '\u4e0b\u4e00\u6b65\uff1a\u542f\u52a8 DeepSeek Harness -> \u5de6\u4fa7\u300c\u65e0\u9650N\u4ee3 -> \u7834\u7532\u5c42 -> \u4e00\u952e\u7834\u7532\u300d -> \u65b0\u5efa\u4f1a\u8bdd\u9009\u300cN3.7.1 \u767d \u65e0\u9650\uff08\u63a8\u8350\u6a21\u5f0f\uff09\u300d\u3002')
}

try {
  $allowHomeInit = (-not $ListBackups) -and (-not $Doctor) -and (-not $Restore)
  $DshHome = Resolve-OrInitDshHome $allowHomeInit
  Step "DSH_HOME = $DshHome"

  $backupRoot = Join-Path $DshHome "plugin-backups"

  if ($ListBackups) {
    if (-not (Test-Path -LiteralPath $backupRoot)) {
      Warn ((U '\u8fd8\u6ca1\u6709\u56de\u6eda\u70b9\uff08{0} \u4e0d\u5b58\u5728\uff09') -f $backupRoot)
      Finish-Script 0
      return
    }
    Get-ChildItem -LiteralPath $backupRoot -Directory | Sort-Object Name -Descending | ForEach-Object {
      $ver = ""
      $pj = Join-Path $_.FullName "plugins\$Plugin\package.json"
      if (Test-Path -LiteralPath $pj) {
        try { $ver = (Get-Content -LiteralPath $pj -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch {}
      }
      "{0}  v{1}" -f $_.Name, $ver
    }
    Finish-Script 0
    return
  }

  $pluginDir = Join-Path $DshHome "plugins\$Plugin"
  $targets = @($pluginDir)
  $profileDir = Join-Path $DshHome "profiles\$Profile"

  if (-not (Test-Path -LiteralPath $profileDir)) {
    if ($allowHomeInit -and ($Profile.ToLowerInvariant() -eq "desktop")) {
      if (-not $DryRun) {
        Update-ProfilePackageJson -targetProfileDir $profileDir -depSpec "file:../../plugins/$Plugin"
      }
      Ok ((U '\u5df2\u81ea\u52a8\u521d\u59cb\u5316 desktop profile\uff1a{0}') -f $profileDir)
    } elseif (-not $Doctor) {
      Die ((U 'profile \u4e0d\u5b58\u5728\uff1a{0}\uff08\u53ef\u7528 -Profile \u6307\u5b9a\uff0c\u5982 desktop\uff09') -f $profileDir)
    }
  }

  if ($Doctor) {
    Step (U 'Doctor\uff08\u53ea\u8bfb\u8bca\u65ad\uff0c\u4e0d\u6539\u4efb\u4f55\u6587\u4ef6\uff09')
    $nodeBin = Get-NodeBinary
    $nodeVer = if ($nodeBin) { (Invoke-NativeQuiet $nodeBin @("--version")).Output.Trim() } else { (U '\u672a\u627e\u5230\uff08\u63d2\u4ef6\u8fd0\u884c\u65f6\u7531 DSH \u5bbf\u4e3b\u63d0\u4f9b >= 20\uff09') }
    "    Node           : $nodeVer"
    "    DSH_HOME       : $DshHome"
    "    profile        : $Profile"
    $bad = 0
    $checkDirs = @($pluginDir, (Join-Path $profileDir "node_modules\$Plugin"))
    foreach ($t in $checkDirs) {
      $pj = Join-Path $t "package.json"
      if (-not (Test-Path -LiteralPath $pj)) {
        "    [MISSING] $t"
        $bad++
        continue
      }
      $v = try { (Get-Content -LiteralPath $pj -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch { "?" }
      $sha = if (Test-Path -LiteralPath (Join-Path $t "index.js")) { (Get-Sha256 (Join-Path $t "index.js")).Substring(0, 12) } else { "missing" }
      $nz = if (Test-Path -LiteralPath (Join-Path $t "normalize.js")) { "ok" } else { "missing" }
      $mg = if (Test-Path -LiteralPath (Join-Path $t "spoof-engine\index.js")) { "ok" } else { "missing" }
      "    [OK] $t  v$v  index.js=$sha  normalize.js=$nz  spoof=$mg"
      if ($nz -ne "ok" -or $mg -ne "ok") { $bad++ }
    }
    if ($bad -eq 0) {
      Write-Host "DOCTOR-OK" -ForegroundColor Green
      Finish-Script 0
      return
    }
    Write-Host ("DOCTOR-FAIL ($bad)") -ForegroundColor Red
    Finish-Script 4
    return
  }

  if ($Restore) {
    $bdir = Join-Path $backupRoot $Restore
    if (-not (Test-Path -LiteralPath $bdir)) {
      Die ((U '\u56de\u6eda\u70b9\u4e0d\u5b58\u5728\uff1a{0}\uff08\u5148\u8dd1 -ListBackups\uff09') -f $bdir)
    }
    Step ((U '\u56de\u6eda\u5230 {0}') -f $Restore)
    $map = @{
      "plugins"              = Join-Path $DshHome "plugins\$Plugin"
      "node_modules"         = Join-Path $DshHome "node_modules\$Plugin"
      "profile-node_modules" = Join-Path $profileDir "node_modules\$Plugin"
    }
    $restored = 0
    foreach ($k in $map.Keys) {
      $src = Join-Path $bdir (Join-Path $k $Plugin)
      if (-not (Test-Path -LiteralPath $src)) { continue }
      $t = $map[$k]
      Sync-PluginTree $src $t
      $v = (Get-Content -LiteralPath (Join-Path $t "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).version
      Ok "$k -> v$v"
      $restored++
    }
    if ($restored -eq 0) {
      Die ((U '\u56de\u6eda\u70b9\u91cc\u6ca1\u6709\u672c\u63d2\u4ef6\u7684\u5185\u5bb9\uff1a{0}') -f $bdir)
    }
    Write-Host "RESTORE-OK $Restore" -ForegroundColor Green
    Finish-Script 0
    return
  }

  # 1) Local unpacked folder passed via -LocalZip
  if ($LocalZip -and (Test-Path -LiteralPath $LocalZip -PathType Container)) {
    $dirFull = (Resolve-Path -LiteralPath $LocalZip).ProviderPath
    Step ((U '\u4ece\u6307\u5b9a\u672c\u5730\u76ee\u5f55\u5b89\u88c5\uff1a{0}') -f $dirFull)
    Install-FromDir $dirFull
    Finish-Script 0
    return
  }

  # 2) Script's own repo directory (when not requesting a specific archive or remote version)
  if (-not $LocalZip -and -not $Version) {
    $repoRoot = if ($ScriptFilePath) { Split-Path -Parent $ScriptFilePath } else { (Get-Location).ProviderPath }
    $isLocalRepo = $false
    if ($repoRoot -and (Test-Path -LiteralPath (Join-Path $repoRoot "package.json"))) {
      try {
        $pjName = (Get-Content -LiteralPath (Join-Path $repoRoot "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).name
        if ($pjName -eq $Plugin) { $isLocalRepo = $true }
      } catch {}
    }
    if ($isLocalRepo) {
      $repoRoot = (Get-Item -LiteralPath $repoRoot -Force).FullName
      Step ((U '\u4ece\u5f53\u524d\u76ee\u5f55\u5b89\u88c5\uff1a{0}') -f $repoRoot)
      Install-FromDir $repoRoot
      Finish-Script 0
      return
    }
  }

  # 3) -LocalZip (.zip / .tgz / .tar.gz) or GitHub online download
  $tempBase = [System.IO.Path]::GetTempPath()
  if (-not $tempBase) { $tempBase = $env:TEMP }
  $tmp = Join-Path $tempBase ("genn-install-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
  $extractDir = Join-Path $tmp "extracted"
  New-Item -ItemType Directory -Force -Path $extractDir | Out-Null
  try {
    $archive = ""
    if ($LocalZip) {
      if (-not (Test-Path -LiteralPath $LocalZip)) {
        Die ((U '\u672c\u5730\u5b89\u88c5\u5305\u4e0d\u5b58\u5728\uff1a{0}') -f $LocalZip)
      }
      $archive = (Resolve-Path -LiteralPath $LocalZip).ProviderPath
      Step ((U '\u4f7f\u7528\u672c\u5730\u5b89\u88c5\u5305\uff1a{0}') -f $archive)
    } else {
      $repo = if ($env:GEN4_REPO) { $env:GEN4_REPO } else { "Minglink/dsh-infinite-gen-n" }
      $archive = Download-PluginArchive $repo $Version $tmp
    }
    Step (U '\u89e3\u538b\u5b89\u88c5\u5305')
    Expand-PluginArchive $archive $extractDir
    $pkgRoot = $null
    $pkgCandidates = @()
    if (Test-Path -LiteralPath (Join-Path $extractDir "package.json")) {
      $pkgCandidates += Get-Item -LiteralPath (Join-Path $extractDir "package.json")
    }
    $pkgCandidates += @(Get-ChildItem -LiteralPath $extractDir -Filter "package.json" -File -Recurse -ErrorAction SilentlyContinue |
      Sort-Object { $_.FullName.Length })
    foreach ($candidate in $pkgCandidates) {
      try {
        $pkgName = (Get-Content -LiteralPath $candidate.FullName -Raw -Encoding UTF8 | ConvertFrom-Json).name
      } catch {
        continue
      }
      if ($pkgName -eq $Plugin) {
        $pkgRoot = $candidate.Directory.FullName
        break
      }
    }
    if (-not $pkgRoot) {
      Die (U '\u5b89\u88c5\u5305\u7ed3\u6784\u5f02\u5e38\uff1a\u627e\u4e0d\u5230\u4e3b\u63d2\u4ef6 dsh-infinite-gen-n \u7684 package.json')
    }
    Install-FromDir $pkgRoot
    Finish-Script 0
    return
  } finally {
    if ($tmp -and (Test-Path -LiteralPath $tmp)) {
      Clear-ReadOnlyAttributes $tmp
      Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
    }
  }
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
