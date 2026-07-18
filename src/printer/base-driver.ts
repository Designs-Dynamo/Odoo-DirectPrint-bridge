import { Printer, PrinterStatus } from '../models/printer';
import { logger } from '../utils/logger';
import { eventEmitter } from '../events/event-emitter';

export abstract class BasePrinterDriver {
  protected printer: Printer;

  constructor(printer: Printer) {
    this.printer = printer;
  }

  abstract connect(): Promise<void>;
  abstract disconnect(): Promise<void>;
  abstract sendRaw(data: Buffer): Promise<void>;
  abstract checkStatus(): Promise<PrinterStatus>;

  getPrinterConfig(): Printer {
    return this.printer;
  }

  updatePrinterConfig(updated: Printer) {
    this.printer = updated;
  }

  protected updateStatus(newStatus: PrinterStatus, error?: string) {
    if (this.printer.status !== newStatus) {
      logger.info(`Printer [${this.printer.name}] status changed from ${this.printer.status} to ${newStatus}`);
      this.printer.status = newStatus;
      this.printer.lastSeen = new Date().toISOString();

      eventEmitter.emit('printer:status', this.printer);
      if (newStatus === 'online') {
        eventEmitter.emit('printer:online', this.printer);
      } else if (newStatus === 'offline') {
        eventEmitter.emit('printer:offline', this.printer);
      } else if (newStatus === 'error') {
        eventEmitter.emit('printer:error', this.printer, error || 'Unknown printer error');
      }
    }
  }
}
