@echo off
net session >nul 2>&1
if %errorLevel% == 0 (
    echo Administrative permissions confirmed.
) else (
    echo CRITICAL ERROR: Please run this installer as an Administrator!
    echo Right-click this file and select "Run as administrator".
    pause
    exit /b 1
)

echo ==========================================================
echo    Installing Odoo POS Multi Printer Bridge Windows Service
echo ==========================================================

cd /d "%~dp0.."

echo 1. Installing npm dependencies...
call npm install
if %errorLevel% neq 0 (
    echo Failed to install dependencies. Exiting.
    pause
    exit /b 1
)

echo 2. Building TypeScript application...
call npm run build
if %errorLevel% neq 0 (
    echo TypeScript compilation failed. Exiting.
    pause
    exit /b 1
)

echo 3. Configuring Windows Firewall (Opening Port 8080)...
netsh advfirewall firewall add rule name="Odoo POS Printer Bridge" dir=in action=allow protocol=TCP localport=8080 profile=private,domain >nul 2>&1
if %errorLevel% == 0 (
    echo Firewall rule added successfully.
) else (
    echo Failed to configure firewall rule. Skipping.
)

echo 4. Registering and starting Windows Background Service...
node "%~dp0windows-service.js"
if %errorLevel% neq 0 (
    echo Service registration failed. Please ensure node-windows dependencies are resolved.
    pause
    exit /b 1
)

echo ==========================================================
echo Installation complete! 
echo Service "OdooPOSPrinterBridge" is now running in the background.
echo You can access the dashboard at http://127.0.0.1:8080
echo ==========================================================
pause
