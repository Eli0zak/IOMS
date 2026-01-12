@echo off
echo 🔄 Resetting database...
echo.

REM Stop any running server (optional)
echo ⏹️  Stopping server if running...
taskkill /F /IM node.exe 2>nul

REM Delete old database
echo 🗑️  Deleting old database...
if exist server\ioms.db del server\ioms.db
echo    ✅ Old database deleted

REM Initialize new database
echo 📦 Creating new database...
call npm run init-db

echo.
echo ✅ Database reset complete!
echo.
echo 🚀 Now run: npm run dev
echo.
pause
