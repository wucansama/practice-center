@echo off
title 实践中心 · 运营数据管理平台
cd /d "%~dp0"

echo ==============================================
echo   实践中心 · 运营数据管理平台  启动
echo ==============================================
echo.
echo 正在启动 MySQL 与后端服务，请稍候...
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1"
if errorlevel 1 (
  echo.
  echo [启动失败] 请查看上方错误信息，或联系管理员。
  pause
  exit /b 1
)

echo.
echo 浏览器将自动打开系统首页...
start "" "http://127.0.0.1:3001"

echo.
echo 如果浏览器没有自动打开，请手动访问：http://127.0.0.1:3001
echo 本窗口可以关闭，服务会继续在后台运行。
echo.
timeout /t 8 >nul