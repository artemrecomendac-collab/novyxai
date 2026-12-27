@echo off
setlocal
if not exist "%~dp0playground\" mkdir "%~dp0playground"
pushd "%~dp0playground" || exit /b 1
call "%~dp0novyxai.cmd" %*
popd
