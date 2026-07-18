#!/bin/bash

if [ "$EUID" -ne 0 ]; then
  echo "CRITICAL ERROR: Please run this installer as root (e.g. using sudo)."
  exit 1
fi

echo "=========================================================="
echo "    Installing Odoo POS Multi Printer Bridge Linux Service"
echo "=========================================================="

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$PROJECT_DIR"

echo "1. Installing npm dependencies..."
npm install
if [ $? -ne 0 ]; then
  echo "Failed to install dependencies. Exiting."
  exit 1
fi

echo "2. Building TypeScript application..."
npm run build
if [ $? -ne 0 ]; then
  echo "TypeScript compilation failed. Exiting."
  exit 1
fi

echo "3. Creating systemd service file..."
SERVICE_FILE="/etc/systemd/system/odooposbridge.service"

cat <<EOF > "$SERVICE_FILE"
[Unit]
Description=Odoo POS Multi Printer Bridge Service
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=$PROJECT_DIR
ExecStart=$(which node) dist/index.js
Restart=always
RestartSec=10
StandardOutput=syslog
StandardError=syslog
SyslogIdentifier=odooposbridge
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF

echo "4. Reloading systemd daemon and starting service..."
systemctl daemon-reload
systemctl enable odooposbridge.service
systemctl start odooposbridge.service

if [ $? -eq 0 ]; then
  echo "=========================================================="
  echo "Installation complete!"
  echo "Service 'odooposbridge' is now running in the background."
  echo "You can check status using: systemctl status odooposbridge"
  echo "Access the dashboard at http://127.0.0.1:8080"
  echo "=========================================================="
else
  echo "Failed to start service. Please inspect standard logs."
  exit 1
fi
