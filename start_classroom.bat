@echo off
title Tutor Studio - 10 Mobile Pilot
cd /d "%~dp0"
echo Starting shared LAN backend for a 10-device test.
echo AI requests are queued; Groq rate limits still apply.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\server.ps1" -Restart
echo.
pause
