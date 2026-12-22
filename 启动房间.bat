@echo off
chcp 65001 >nul
title 生日3D房间服务 - 关掉窗口即停止
cd /d "%~dp0"
start "" http://localhost:5173
"D:\node\node.exe" tools\serve.mjs 5173
