@echo off
where node.exe >nul 2>nul
if errorlevel 1 (
  echo [AoF Review] Node.js 22 or later was not found. Open Screenshots.html in the review package for the offline fallback.
  pause
  exit /b 1
)
node "%~dp0review-aof.mjs" %*
if errorlevel 1 (
  echo [AoF Review] Startup stopped. The reason is printed above.
  pause
  exit /b 1
)
