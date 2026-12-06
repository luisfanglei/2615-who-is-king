@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

if exist "%~dp0runtime\python.exe" (
  set "PYTHON_EXE=%~dp0runtime\python.exe"
) else (
  where python >nul 2>nul
  if errorlevel 1 (
    echo.
    echo [错误] 找不到内置 Python 运行时。
    echo 请先把整个 ZIP 完整解压，不要直接在压缩包里双击。
    echo 便携包需要 64 位 Windows 10 或 Windows 11。
    echo.
    pause
    exit /b 1
  )
  set "PYTHON_EXE=python"
)

echo.
echo 正在启动《2615谁做王？》...
echo 浏览器会在服务器就绪后自动打开。
echo 请保持此窗口开启；关闭窗口或按 Ctrl+C 即可停止游戏服务器。
echo.

"%PYTHON_EXE%" -u "%~dp0server.py" --open-browser

if errorlevel 1 (
  echo.
  echo [错误] 游戏服务器启动失败。
  echo 请确认：
  echo 1. ZIP 已完整解压；
  echo 2. runtime 文件夹和 server.py 位于同一目录；
  echo 3. 8000 端口没有被其他程序占用；
  echo 4. Windows 安全软件没有阻止 runtime\python.exe。
  echo.
  pause
)
