@echo off
cd /d "%~dp0"
title Tutor Studio - three account-isolated pilot groups
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\classroom_groups.ps1"
pause
