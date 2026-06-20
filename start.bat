@echo off
echo Starting Backend...
start "Backend" cmd /k "cd /d %~dp0server && npm run dev"

echo Starting Frontend...
start "Frontend" cmd /k "cd /d %~dp0client && npm run dev"

echo.
echo Services starting:
echo - Backend: http://localhost:3001
echo - Frontend: http://127.0.0.1:5173
echo.
echo Press any key to exit (services will keep running)...
pause >nul
