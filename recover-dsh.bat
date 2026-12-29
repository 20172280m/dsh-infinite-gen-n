@echo off
setlocal
chcp 65001 >nul 2>&1
set "GENN_RECOVER=%~dp0recover-dsh.ps1"
if not exist "%GENN_RECOVER%" (
  echo [X] Missing recover-dsh.ps1 next to this launcher: "%GENN_RECOVER%"
  powershell.exe -NoProfile -Command "Write-Host ([regex]::Unescape('    [X] \u672a\u627e\u5230\u540c\u76ee\u5f55\u4e0b\u7684 recover-dsh.ps1\u3002\u8bf7\u5148\u5c06\u538b\u7f29\u5305\u3010\u5b8c\u6574\u89e3\u538b\u5230\u666e\u901a\u6587\u4ef6\u5939\u3011\u540e\u518d\u53cc\u51fb\u8fd0\u884c\uff01')) -ForegroundColor Red" 2>nul
  if not defined NO_PAUSE pause
  exit /b 3
)
pushd "%TEMP%" 2>nul
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%GENN_RECOVER%" %*
set "EC=%ERRORLEVEL%"
popd 2>nul
if not defined NO_PAUSE (
  if not "%EC%"=="0" (
    pause
  ) else (
    echo %cmdcmdline% | find /i "/c" >nul && pause
  )
)
exit /b %EC%
