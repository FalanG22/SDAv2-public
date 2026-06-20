@echo off
echo Stopping all node processes...

taskkill /F /IM node.exe 2>nul

echo.
echo All services stopped.
echo.
pause
