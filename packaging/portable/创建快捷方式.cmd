@echo off
chcp 65001 >nul
title DeepSpace - 创建快捷方式
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0create_shortcut.ps1"
if errorlevel 1 (
  echo 创建失败：请先把压缩包完整解压，再双击本文件重试。
) else (
  echo 已创建桌面和开始菜单快捷方式。
)
pause
