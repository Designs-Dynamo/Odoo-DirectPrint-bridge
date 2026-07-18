# Setup Guide - Odoo POS Multi Printer Bridge

Welcome to the **Odoo Online POS Multi Printer Bridge** setup guide! 

This document explains how to set up the desktop print bridge service, install the browser extension, configure your thermal printers, and start printing directly from your Odoo Online SaaS POS workspace.

---

## 1. System Requirements

Before you begin, ensure you have:
1.  **Node.js (v18.0.0 or higher)** installed on the PC connected to your thermal printers. Download it from [nodejs.org](https://nodejs.org/).
2.  Your thermal printers connected and configured on the computer (USB, LAN Network, Bluetooth COM, or standard Windows Print Spooler queues).
3.  Google Chrome or Microsoft Edge browser.

---

## 2. Setting Up the Local Print Bridge

The Print Bridge runs as a background service on your local PC. It receives orders from the browser extension, formats them using ESC/POS formatting templates, and queues them for your local printers.

### Windows (Automated Service Installation)
To configure the bridge as a background Windows Service that launches automatically when the computer boots:
1.  Open the **Start Menu**, search for **Command Prompt** (cmd), right-click it, and select **Run as Administrator**.
2.  Navigate to the project root folder:
    ```cmd
    cd /d D:\projects\Modules\pos_multi_printer_bridge
    ```
3.  Run the installer script:
    ```cmd
    call installer\install-service.bat
    ```
    *This script installs libraries, compiles the TypeScript files, opens local port `8080` in Windows Defender Firewall, and registers the service named `OdooPOSPrinterBridge`.*

### Linux (Systemd Service Installation)
1.  Open a terminal and navigate to the project directory.
2.  Run the systemd configuration script:
    ```bash
    sudo chmod +x installer/install-service.sh
    sudo ./installer/install-service.sh
    ```

### Manual Interactive Mode (For Testing/Logs)
If you prefer running the server in your active command line window to see print request logs in real-time:
1.  Open a terminal in the project directory.
2.  Run the commands:
    ```bash
    npm install
    npm run build
    npm run dev
    ```
3.  Keep the command line window open. The server is active at `http://localhost:8080`.

---

## 3. Installing the Browser Extension

Since Odoo Online is a fully-managed SaaS platform, the browser extension hooks Odoo's validate button locally.

1.  Open **Google Chrome** or **Microsoft Edge**.
2.  Go to the extensions management screen:
    *   Chrome: `chrome://extensions/`
    *   Edge: `edge://extensions/`
3.  Enable **"Developer mode"** (using the toggle switch at the top-right).
4.  Click **"Load unpacked"** (button at the top-left).
5.  Select the **`browser-extension/`** folder inside your project directory.
6.  The **Odoo POS Multi Printer Connector** extension is now active.

---

## 4. Initial Configurations

### Step A: Configure Extension Settings
1.  Click the **puzzle icon** in your browser toolbar to open extensions.
2.  Click **Odoo POS Multi Printer Connector**.
3.  Click **Configure Settings**.
4.  Set the **Local Bridge URL** to `http://127.0.0.1:8080`.
5.  Click **Test Connection** (you should see a green success alert confirming connection to the bridge).
6.  Click **Save Settings**.

### Step B: Configure Local Printers & Category Routing
1.  Open your browser and navigate to:  
    [**http://127.0.0.1:8080**](http://127.0.0.1:8080)
2.  Click the **Discover** button to scan USB ports, Windows Spooler queues, or virtual COM serial ports.
3.  Click **Add Printer** to register a printer:
    *   **Friendly Name**: A label (e.g. `Kitchen Printer` or `Cashier Receipt`).
    *   **Connection Type**: Choose `windows`, `usb`, `network`, or `bluetooth`.
    *   **Port Address / Queue Name**: Input the connection details (e.g., spooler name `EPSON TM-T20II`, network IP `192.168.1.100`, or virtual COM port `COM3`).
    *   **Categories**: Specify which Odoo categories go to this printer:
        *   For customer receipts: Enter **`receipt`** in the categories list.
        *   For kitchen printers: Enter Odoo category names or IDs (e.g., **`food, pizza, burgers`**).
        *   For drinks/bar printers: Enter **`drinks, beverages`**.
4.  Click **Save Printer** and click the **Test** button to verify that a test ticket prints.

---

## 5. Testing the Printing Flow

1.  Open your **Odoo Online POS** session inside Chrome or Edge.
2.  Make a transaction and click **Payment** to navigate to the validation screen.
3.  Click the **Validate** button:
    *   The extension instantly captures the complete order dataset.
    *   The print bridge splits the order items based on your category mappings, sends kitchen tickets (KOTs) to your kitchen printers, and prints the full bill to your receipt printer.
    *   The validation completes instantly in Odoo POS, skipping native print dialogs entirely!
