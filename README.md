# Odoo POS Multi Printer Bridge

A robust, production-ready local printing bridge designed specifically for **Odoo Online SaaS (v19)**. It runs as a local background daemon on the client machine and integrates with a **Chrome / Edge Browser Extension** to enable direct, unlimited, and multi-printer ESC/POS printing from the browser without using external paid relays, native browser print dialogues, or Odoo IoT Boxes.

---

## Target Architecture

```
Odoo Online POS (Browser)
          │
          ▼ (Extension Injected Listener)
[ Chrome / Edge Extension ]
          │
          ▼ (POST json to localhost)
[ Odoo POS Multi Printer Bridge (Node.js) ] ── (Processes category routing & queue)
          │
          ▼
[ Printers (Windows Spooler / USB / TCP / Bluetooth COM) ]
```

---

## Installation & Setup

### 1. Start the Local Print Service
Ensure **Node.js** (v18 or later) is installed on the computer connected to the printers.

1.  Open **Command Prompt** or **PowerShell** as Administrator.
2.  Navigate to the project root directory:
    ```cmd
    cd /d D:\projects\Modules\pos_multi_printer_bridge
    ```
3.  Install dependencies and build the service:
    ```cmd
    npm install
    npm run build
    ```
4.  Launch the print bridge service:
    ```cmd
    npm run dev
    ```
    *Note: To run this permanently as a background service on Windows, run `call installer\install-service.bat` from an Administrator Command Prompt.*

---

### 2. Install the Chrome / Edge Extension
1.  Open Google Chrome or Microsoft Edge.
2.  Navigate to the Extensions management page:
    *   Chrome: `chrome://extensions/`
    *   Edge: `edge://extensions/`
3.  In the top-right corner, toggle the **"Developer mode"** switch to **ON**.
4.  Click the **"Load unpacked"** button at the top-left.
5.  Select the **`browser-extension/`** folder located in this workspace.

---

### 3. Configure the Bridge URL & Test Connection
1.  Click the **Extension puzzle icon** in your browser toolbar.
2.  Click **Odoo POS Multi Printer Connector** and click **Configure Settings**.
3.  Set the **Local Bridge URL** to `http://127.0.0.1:8080` (default).
4.  Click **Test Connection** to verify that the extension can connect to the print service.
5.  Click **Save Settings**.

---

### 4. Configure Printer Category Mappings
1.  Open your browser and navigate to: [**http://127.0.0.1:8080**](http://127.0.0.1:8080) to load the **Print Bridge Dashboard**.
2.  Add your thermal printers (via Windows Spooler, raw USB VID/PID, TCP IP, or Bluetooth virtual COM ports).
3.  Under the **Categories** field of each printer card, input the Odoo POS categories you want to route to that printer:
    *   For receipt printers: Add `receipt` to the categories list.
    *   For kitchen printers: Add category names (e.g. `drinks, food`) or Odoo POS category IDs.
4.  Save the configurations.

---

### 5. Open Odoo POS & Start Printing
1.  Log in to your **Odoo Online SaaS** database.
2.  Open your Point of Sale (POS) session.
3.  Perform a sale transaction.
4.  When you click the **Validate** button on the payment screen, the extension intercepts the validation:
    *   The complete order JSON payload is captured and sent to the bridge.
    *   The print bridge processes the items categories, maps them to the appropriate printers, formats the templates, and prints them.
    *   The validation flow completes instantly in the browser without any print dialogues!

---

## REST API Reference (/api/v1)

### POST `/api/v1/orders`
Submits a raw completed transaction payload from Odoo for category routing and printing.
- **Payload Schema**:
  ```json
  {
    "orderId": "order-1234",
    "orderNumber": "POS-001",
    "receiptNumber": "POS-001",
    "date": "18/07/2026",
    "time": "20:30",
    "cashier": "Admin",
    "customer": "John",
    "tableName": "Table 4",
    "floorName": "First Floor",
    "orderType": "Dine-In",
    "subtotal": 100,
    "taxTotal": 10,
    "discount": 0,
    "grandTotal": 110,
    "payments": [{ "method": "Cash", "amount": 110 }],
    "change": 0,
    "lines": [
      {
        "productName": "Coffee",
        "qty": 1,
        "unitPrice": 100,
        "discount": 0,
        "subtotal": 100,
        "categories": [12],
        "categoryName": "Drinks"
      }
    ]
  }
  ```

### GET `/api/v1/printers`
Returns list of all configured local printers.

### GET `/api/v1/jobs`
Returns queue history list.

### GET `/api/v1/status`
Returns live state of all configured printers.

### POST `/api/v1/test`
Triggers local print test command for a printer.

### POST `/api/v1/discover`
Scans local hardware buses for PnP USB, Spooler, and Bluetooth virtual COM devices.
