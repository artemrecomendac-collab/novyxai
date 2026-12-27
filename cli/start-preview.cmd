@echo off
setlocal
cd /d "%~dp0"
call npm.cmd install --ignore-scripts --no-fund --no-audit
if errorlevel 1 goto fail
call npm.cmd test
if errorlevel 1 goto fail
if not exist "playground\" mkdir "playground"
cd playground || goto fail
node "..\cli.ts"
if errorlevel 1 goto fail
exit /b 0
:fail
echo Could not start preview. Original project untouched.
pause
exit /b 1
