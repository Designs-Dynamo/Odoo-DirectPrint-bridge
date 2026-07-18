const Service = require('node-windows').Service;
const path = require('path');

const svc = new Service({
  name: 'OdooPOSPrinterBridge',
  description: 'Odoo POS Online Multi Printer local bridge service.',
  script: path.join(__dirname, '../dist/index.js'),
  nodeOptions: [
    '--harmony',
    '--max_old_space_size=512'
  ]
});

svc.on('install', function () {
  console.log('Odoo POS Printer Bridge service installed successfully.');
  svc.start();
  console.log('Service started.');
});

svc.on('alreadyinstalled', function () {
  console.log('Service is already installed.');
});

svc.on('invalidinstallation', function () {
  console.log('Invalid service installation detected.');
});

svc.on('uninstall', function() {
  console.log('Odoo POS Printer Bridge service uninstalled.');
});

const action = process.argv[2];
if (action === 'uninstall') {
  svc.uninstall();
  console.log('Uninstalling service...');
} else {
  svc.install();
}
