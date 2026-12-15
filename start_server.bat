@echo off
setlocal
title MINE DATA - Quarry ^& Crusher LAN Server

set "ROOT_DIR=%~dp0"
set "BACKEND_DIR=%ROOT_DIR%backend"
set "FRONTEND_DIR=%ROOT_DIR%frontend"
set "PYTHON_EXE=%BACKEND_DIR%\.venv\Scripts\python.exe"

echo ============================================================
echo   MINE DATA - Single Site Quarry ^& Crusher Management System
echo ============================================================
echo.

if not exist "%PYTHON_EXE%" (
    echo [ERROR] Python virtual environment not found at:
    echo   %PYTHON_EXE%
    echo Please create the venv and install backend\requirements.txt first.
    pause
    exit /b 1
)

if not exist "%FRONTEND_DIR%\dist\index.html" (
    echo [INFO] Frontend production build not found. Building now...
    pushd "%FRONTEND_DIR%"
    call npm.cmd run build
    if errorlevel 1 (
        popd
        echo [ERROR] Frontend build failed.
        pause
        exit /b 1
    )
    popd
)

echo Local Access (this laptop):
echo   http://localhost:8000
echo.
echo LAN / Wi-Fi Access (for other office/site computers):
powershell -NoProfile -Command "Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | ForEach-Object { Write-Host ('  http://' + $_.IPAddress + ':8000  (' + $_.InterfaceAlias + ')') }"
echo.
echo Press Ctrl+C in this window to stop the server safely.
echo ============================================================
echo.

cd /d "%BACKEND_DIR%"
"%PYTHON_EXE%" -m uvicorn app.main:app --host 0.0.0.0 --port 8000

pause
