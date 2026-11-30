@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

echo.
echo   PeaPress - launching your website
echo   ---------------------------------

where node >nul 2>nul
if errorlevel 1 goto NO_NODE

for /f "delims=" %%V in ('node -v 2^>^&1') do set "NODE_VERSION=%%V"
echo   Node.js !NODE_VERSION! detected.

node peapress.js start %*
if errorlevel 1 goto FAILED
exit /b 0

:NO_NODE
echo   Node.js is not installed on this computer.
where winget >nul 2>nul
if errorlevel 1 goto MANUAL
choice /c YN /n /m "   Install Node.js automatically now? [Y/N]: "
if errorlevel 2 goto MANUAL
echo   Installing Node.js LTS (one time only)...
winget install --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
echo.
echo   Done. Close this window, then double-click start.bat again.
goto END

:MANUAL
echo   1. Open https://nodejs.org/
echo   2. Click the big green LTS button and install it.
echo   3. Double-click start.bat again.
start "" "https://nodejs.org/"
goto END

:FAILED
echo   PeaPress could not start. Please check the messages above.

:END
echo.
pause
