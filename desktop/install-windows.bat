@echo off
setlocal
title Longclaw 1.3 PC Setup Builder
echo.
echo  =============================================
echo   Longclaw 1.3 - Windows PC Installer Builder
echo  =============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo  [!] Node.js is required to compile the Windows .exe installer.
  echo  Download Node.js LTS from https://nodejs.org and re-run this script.
  pause
  exit /b 1
)

echo  [1/2] Installing desktop dependencies...
call npm install
if errorlevel 1 (
  echo  [!] npm install failed.
  pause
  exit /b 1
)

echo  [2/2] Building Longclaw Windows Setup (.exe)...
call npm run build:win
if errorlevel 1 (
  echo  [!] Build failed.
  pause
  exit /b 1
)

echo.
echo  [OK] Done! Your Windows installer is ready in:
echo       %cd%\dist-installers\
echo.
explorer "%cd%\dist-installers"
pause
