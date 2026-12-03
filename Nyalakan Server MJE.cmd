@echo off
title MJE - Status Server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
 echo Node.js belum tersedia. Pasang Node.js lalu coba lagi.
 pause
 exit /b 1
)
node tools\start-server-status.mjs
echo.
echo Jendela boleh ditutup. Untuk mencoba lagi, buka shortcut kembali.
pause
