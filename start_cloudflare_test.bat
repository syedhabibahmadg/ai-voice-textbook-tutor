@echo off
cd /d "%~dp0"
echo Start start_three_groups.bat first and leave it running.
echo Temporary public testing links: anyone with a link can use its backend.
echo Close these tunnel windows to stop public access.
for %%P in (8000 8001 8002) do start "Tutor HTTPS %%P" "%~dp0..\work\tools\cloudflared.exe" tunnel --protocol http2 --url http://127.0.0.1:%%P
