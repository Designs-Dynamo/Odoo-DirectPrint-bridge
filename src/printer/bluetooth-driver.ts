import fs from 'fs';
import { BasePrinterDriver } from './base-driver';
import { PrinterStatus } from '../models/printer';
import { logger } from '../utils/logger';

export class BluetoothPrinterDriver extends BasePrinterDriver {

  async connect(): Promise<void> {
    const portName = this.printer.queueName || 'COM3';
    const portPath = `\\\\.\\${portName}`;

    logger.info(`Validating Bluetooth virtual COM port [${this.printer.name}] at ${portName}`);

    try {
      const fd = fs.openSync(portPath, 'r+');
      fs.closeSync(fd);
      this.updateStatus('online');
    } catch (err: any) {
      logger.error(`Failed to access Bluetooth COM port [${portName}]:`, err);
      this.updateStatus('offline', err.message);
      throw err;
    }
  }

  async disconnect(): Promise<void> {
    this.updateStatus('offline');
  }

  async sendRaw(data: Buffer): Promise<void> {
    const portName = this.printer.queueName || 'COM3';
    const portPath = `\\\\.\\${portName}`;

    this.updateStatus('printing');

    return new Promise((resolve, reject) => {
      try {
        const stream = fs.createWriteStream(portPath, { flags: 'r+' });

        stream.on('open', () => {
          stream.write(data, (writeErr) => {
            stream.end();
            if (writeErr) {
              logger.error(`Write failed on Bluetooth COM port [${portName}]:`, writeErr);
              this.updateStatus('error', writeErr.message);
              reject(writeErr);
            } else {
              logger.info(`Successfully wrote bytes to Bluetooth COM port [${portName}]`);
              this.updateStatus('online');
              resolve();
            }
          });
        });

        stream.on('error', (streamErr) => {
          logger.error(`Stream error on Bluetooth COM port [${portName}]:`, streamErr);
          this.updateStatus('error', streamErr.message);
          stream.end();
          reject(streamErr);
        });
      } catch (err: any) {
        logger.error(`Failed to initiate write stream to Bluetooth COM port [${portName}]:`, err);
        this.updateStatus('error', err.message);
        reject(err);
      }
    });
  }

  async checkStatus(): Promise<PrinterStatus> {
    const portName = this.printer.queueName || 'COM3';
    const portPath = `\\\\.\\${portName}`;

    try {
      const fd = fs.openSync(portPath, 'r+');
      fs.closeSync(fd);
      this.updateStatus('online');
      return 'online';
    } catch (err) {
      this.updateStatus('offline');
      return 'offline';
    }
  }
}
