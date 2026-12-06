@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title 2615 Who Is King
chcp 65001 >nul
set "PYTHONUTF8=1"
set "PYTHONIOENCODING=utf-8"

set "PYTHON_EXE=%~dp0runtime\python.exe"
if exist "%PYTHON_EXE%" goto run_portable

where py >nul 2>nul
if not errorlevel 1 goto run_py_launcher

where python >nul 2>nul
if not errorlevel 1 goto run_system_python

echo.
echo [ERROR] Python runtime was not found.
echo Extract the entire ZIP before starting the game.
echo This package requires 64-bit Windows 10 or Windows 11.
echo.
pause
exit /b 1

:run_portable
echo.
echo Starting 2615 Who Is King...
echo The browser will open automatically when the server is ready.
echo Keep this window open. Press Ctrl+C or close it to stop the server.
echo.
"%PYTHON_EXE%" -u "%~dp0server.py" --open-browser
goto check_result

:run_py_launcher
py -3 -u "%~dp0server.py" --open-browser
goto check_result

:run_system_python
python -u "%~dp0server.py" --open-browser

:check_result
if not errorlevel 1 goto end
echo.
echo [ERROR] The game server could not start.
echo Check that:
echo 1. The ZIP was fully extracted.
echo 2. runtime and server.py are in the same folder.
echo 3. Port 8000 is not being used by another program.
echo 4. Security software did not block runtime\python.exe.
echo.
pause

:end
endlocal
