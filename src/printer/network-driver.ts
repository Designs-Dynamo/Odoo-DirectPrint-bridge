import net from 'net';
import { BasePrinterDriver } from './base-driver';
import { PrinterStatus } from '../models/printer';
import { logger } from '../utils/logger';

export class NetworkPrinterDriver extends BasePrinterDriver {
  private client: net.Socket | null = null;

  async connect(): Promise<void> {
    const ip = this.printer.ip;
    const port = this.printer.port || 9100;

    if (!ip) {
      this.updateStatus('error', 'Missing IP address for network printer');
      throw new Error('Missing IP address for network printer');
    }

    return new Promise((resolve, reject) => {
      logger.info(`Connecting to network printer [${this.printer.name}] at ${ip}:${port}`);
      
      const socket = new net.Socket();
      socket.setTimeout(3000);

      socket.on('connect', () => {
        logger.info(`Connected to network printer [${this.printer.name}]`);
        this.client = socket;
        this.updateStatus('online');
        resolve();
      });

      socket.on('error', (err) => {
        logger.error(`Network printer [${this.printer.name}] connection error:`, err);
        this.updateStatus('offline', err.message);
        socket.destroy();
        reject(err);
      });

      socket.on('timeout', () => {
        logger.error(`Network printer [${this.printer.name}] connection timeout`);
        this.updateStatus('offline', 'Connection timed out');
        socket.destroy();
        reject(new Error('Connection timeout'));
      });

      socket.connect(port, ip);
    });
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      this.client.destroy();
      this.client = null;
    }
    this.updateStatus('offline');
  }

  async sendRaw(data: Buffer): Promise<void> {
    try {
      await this.connect();
    } catch (err) {
      // connect already updates status and throws
      throw err;
    }

    return new Promise((resolve, reject) => {
      if (!this.client) return reject(new Error('Socket client is not initialized'));

      this.updateStatus('printing');

      this.client.write(data, (err) => {
        if (err) {
          logger.error(`Failed to send data to network printer [${this.printer.name}]:`, err);
          this.updateStatus('error', err.message);
          this.disconnect();
          reject(err);
        } else {
          logger.info(`Successfully printed to network printer [${this.printer.name}]`);
          this.updateStatus('online');
          this.disconnect(); 
          resolve();
        }
      });
    });
  }

  async checkStatus(): Promise<PrinterStatus> {
    const ip = this.printer.ip;
    const port = this.printer.port || 9100;

    if (!ip) {
      this.updateStatus('error');
      return 'error';
    }

    return new Promise((resolve) => {
      const socket = new net.Socket();
      socket.setTimeout(2000);

      socket.on('connect', () => {
        socket.destroy();
        this.updateStatus('online');
        resolve('online');
      });

      socket.on('error', () => {
        this.updateStatus('offline');
        socket.destroy();
        resolve('offline');
      });

      socket.on('timeout', () => {
        this.updateStatus('offline');
        socket.destroy();
        resolve('offline');
      });

      socket.connect(port, ip);
    });
  }
}
