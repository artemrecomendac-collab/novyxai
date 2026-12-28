@echo off
setlocal
pushd "%~dp0" || exit /b 1
echo Novyx 0.10.0 - offline browser test, no API requests
node browser.test.js
set "result=%ERRORLEVEL%"
if not "%result%"=="0" echo Browser check failed. See the cause above.
popd
pause
exit /b %result%
