import { Printer } from '../models/printer';
import { BasePrinterDriver } from './base-driver';
import { UsbPrinterDriver } from './usb-driver';
import { NetworkPrinterDriver } from './network-driver';
import { WindowsPrinterDriver } from './windows-driver';
import { BluetoothPrinterDriver } from './bluetooth-driver';

export class PrinterDriverFactory {
  static create(printer: Printer): BasePrinterDriver {
    switch (printer.connectionType) {
      case 'usb':
        return new UsbPrinterDriver(printer);
      case 'network':
        return new NetworkPrinterDriver(printer);
      case 'windows':
        return new WindowsPrinterDriver(printer);
      case 'bluetooth':
        return new BluetoothPrinterDriver(printer);
      default:
        throw new Error(`Unsupported printer connection type: ${printer.connectionType}`);
    }
  }
}
