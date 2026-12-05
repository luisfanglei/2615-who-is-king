@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

if exist "%~dp0runtime\python.exe" (
  set "PYTHON_EXE=%~dp0runtime\python.exe"
) else (
  where python >nul 2>nul
  if errorlevel 1 (
    echo Python was not found.
    echo Use the Windows portable package, or install Python 3 from python.org.
    pause
    exit /b 1
  )
  set "PYTHON_EXE=python"
)

start "2615 Who Is King - Game Server" cmd /k ""%PYTHON_EXE%" "%~dp0server.py""
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8000/"
exit /b 0
