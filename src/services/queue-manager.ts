import { PrintJob } from '../models/job';
import { PrinterQueue } from '../queue/printer-queue';
import { PrinterDriverFactory } from '../printer/driver-factory';
import { BasePrinterDriver } from '../printer/base-driver';
import { logger } from '../utils/logger';
import { configManager } from '../config';
import { eventEmitter } from '../events/event-emitter';

class QueueManager {
  private queues: Map<string, PrinterQueue> = new Map();
  private drivers: Map<string, BasePrinterDriver> = new Map();
  private heartbeatInterval: NodeJS.Timeout | null = null;

  initialize() {
    this.reloadQueues();
    
    eventEmitter.on('config:updated', () => {
      logger.info('Configuration updated. Reloading printer queues...');
      this.reloadQueues();
    });

    this.heartbeatInterval = setInterval(() => {
      this.checkPrintersStatus();
    }, 10000);

    logger.info('QueueManager initialized.');
  }

  shutdown() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    for (const driver of this.drivers.values()) {
      driver.disconnect().catch(err => logger.error('Error disconnecting driver on shutdown:', err));
    }
    this.queues.clear();
    this.drivers.clear();
  }

  private reloadQueues() {
    const printers = configManager.getPrinters();
    const activeIds = new Set<string>();

    for (const printer of printers) {
      if (!printer.enabled) continue;
      activeIds.add(printer.id);

      if (this.queues.has(printer.id)) {
        const driver = this.drivers.get(printer.id);
        if (driver) {
          driver.updatePrinterConfig(printer);
        }
        continue;
      }

      try {
        const driver = PrinterDriverFactory.create(printer);
        const queue = new PrinterQueue(printer.id, driver, configManager.getRetryLimit());
        
        this.drivers.set(printer.id, driver);
        this.queues.set(printer.id, queue);

        logger.info(`Initialized driver and queue for printer: ${printer.name} [${printer.id}]`);
        
        driver.connect().catch(err => {
          logger.warn(`Failed initial connect for printer [${printer.name}]. Will retry on first print job.`, err.message);
        });
      } catch (err) {
        logger.error(`Failed to initialize queue for printer ${printer.name}:`, err);
      }
    }

    for (const id of this.queues.keys()) {
      if (!activeIds.has(id)) {
        logger.info(`Removing printer [${id}] queue.`);
        const driver = this.drivers.get(id);
        if (driver) {
          driver.disconnect().catch(err => logger.error(`Error disconnecting driver on removal:`, err));
        }
        this.queues.delete(id);
        this.drivers.delete(id);
      }
    }
  }

  private async checkPrintersStatus() {
    for (const [id, driver] of this.drivers.entries()) {
      try {
        await driver.checkStatus();
      } catch (err: any) {
        logger.error(`Heartbeat status check failed for printer [${id}]:`, err.message);
      }
    }
  }

  getQueue(printerId: string): PrinterQueue | undefined {
    return this.queues.get(printerId);
  }

  registerDynamicQueue(printerId: string, queue: PrinterQueue, driver: BasePrinterDriver) {
    this.queues.set(printerId, queue);
    this.drivers.set(printerId, driver);
    logger.info(`Dynamically registered queue and driver for printer ID: ${printerId}`);
    driver.connect().catch(err => {
      logger.warn(`Failed initial connect for dynamic printer ID [${printerId}]:`, err.message);
    });
  }

  getDriver(printerId: string): BasePrinterDriver | undefined {
    return this.drivers.get(printerId);
  }

  getAllQueues(): Map<string, PrinterQueue> {
    return this.queues;
  }

  getAllDrivers(): Map<string, BasePrinterDriver> {
    return this.drivers;
  }

  enqueueJob(job: PrintJob) {
    const queue = this.queues.get(job.printerId);
    if (!queue) {
      throw new Error(`No active print queue found for printer ID ${job.printerId}`);
    }
    queue.enqueue(job);
  }
}

export const queueManager = new QueueManager();
export default queueManager;
