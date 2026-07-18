import { BasePrinterDriver } from './base-driver';
import { PrinterStatus } from '../models/printer';
import { logger } from '../utils/logger';

let escpos: any;
let USBAdapter: any;
try {
  escpos = require('escpos');
  USBAdapter = require('escpos-usb');
  escpos.USB = USBAdapter;
} catch (err) {
  logger.error('Failed to load node-escpos or escpos-usb modules. USB printing may be disabled.', err);
}

export class UsbPrinterDriver extends BasePrinterDriver {
  private device: any = null;

  async connect(): Promise<void> {
    if (!escpos || !USBAdapter) {
      this.updateStatus('error', 'node-escpos library not available');
      throw new Error('node-escpos library not available');
    }

    try {
      const vid = this.printer.usbVendorId ? parseInt(this.printer.usbVendorId, 16) : undefined;
      const pid = this.printer.usbProductId ? parseInt(this.printer.usbProductId, 16) : undefined;

      logger.info(`Opening USB Printer: VID=${this.printer.usbVendorId} (${vid}), PID=${this.printer.usbProductId} (${pid})`);
      
      if (vid !== undefined && pid !== undefined) {
        this.device = new escpos.USB(vid, pid);
      } else {
        this.device = new escpos.USB();
      }

      this.updateStatus('online');
    } catch (err: any) {
      logger.error(`Failed to connect to USB printer [${this.printer.name}]:`, err);
      this.updateStatus('offline', err.message);
      throw err;
    }
  }

  async disconnect(): Promise<void> {
    if (this.device) {
      try {
        this.device.close();
      } catch (err) {
        logger.error(`Error closing USB device [${this.printer.name}]:`, err);
      }
      this.device = null;
    }
    this.updateStatus('offline');
  }

  async sendRaw(data: Buffer): Promise<void> {
    if (!this.device) {
      await this.connect();
    }

    return new Promise((resolve, reject) => {
      this.device.open((err: any) => {
        if (err) {
          logger.error(`Failed to open USB device for printing [${this.printer.name}]:`, err);
          this.updateStatus('error', err.message);
          return reject(err);
        }

        this.updateStatus('printing');
        this.device.write(data, (writeErr: any) => {
          this.device.close();
          if (writeErr) {
            logger.error(`Failed to write to USB printer [${this.printer.name}]:`, writeErr);
            this.updateStatus('error', writeErr.message);
            reject(writeErr);
          } else {
            this.updateStatus('online');
            resolve();
          }
        });
      });
    });
  }

  async checkStatus(): Promise<PrinterStatus> {
    try {
      if (!escpos || !USBAdapter) return 'error';
      const vid = this.printer.usbVendorId ? parseInt(this.printer.usbVendorId, 16) : undefined;
      const pid = this.printer.usbProductId ? parseInt(this.printer.usbProductId, 16) : undefined;
      
      const testDev = vid !== undefined && pid !== undefined ? new escpos.USB(vid, pid) : new escpos.USB();
      if (testDev) {
        this.updateStatus('online');
        return 'online';
      }
      this.updateStatus('offline');
      return 'offline';
    } catch (err) {
      this.updateStatus('offline');
      return 'offline';
    }
  }
}
