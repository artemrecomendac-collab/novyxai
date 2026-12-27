@echo off
chcp 65001 >nul
node "%~dp0cli.ts" %*
if errorlevel 1 pause
