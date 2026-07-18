import { PrintJob } from '../models/job';
import { BasePrinterDriver } from '../printer/base-driver';
import { logger } from '../utils/logger';
import { eventEmitter } from '../events/event-emitter';

export class PrinterQueue {
  private printerId: string;
  private driver: BasePrinterDriver;
  private jobs: PrintJob[] = [];
  private history: PrintJob[] = [];
  private isPaused: boolean = false;
  private isProcessing: boolean = false;
  private maxRetries: number = 3;
  private retryDelayMs: number = 3000;

  constructor(printerId: string, driver: BasePrinterDriver, maxRetries = 3) {
    this.printerId = printerId;
    this.driver = driver;
    this.maxRetries = maxRetries;
  }

  enqueue(job: PrintJob) {
    job.status = 'pending';
    this.jobs.push(job);
    
    // Sort by priority (higher priority first) then by creation date (FIFO)
    // Note: jobs.sort returns mutated array
    this.jobs.sort((a, b) => {
      return a.createdAt.localeCompare(b.createdAt);
    });

    logger.info(`Enqueued print job [${job.id}] for printer [${this.printerId}]. Queue size: ${this.jobs.length}`);
    eventEmitter.emit('job:queued', job);
    eventEmitter.emit('queue:size', this.printerId, this.jobs.length);

    this.processNext();
  }

  pause() {
    this.isPaused = true;
    logger.info(`Queue for printer [${this.printerId}] paused.`);
  }

  resume() {
    this.isPaused = false;
    logger.info(`Queue for printer [${this.printerId}] resumed.`);
    this.processNext();
  }

  cancelJob(jobId: string): boolean {
    const idx = this.jobs.findIndex(j => j.id === jobId);
    if (idx !== -1) {
      const [cancelledJob] = this.jobs.splice(idx, 1);
      cancelledJob.status = 'failed';
      cancelledJob.errorMessage = 'Job cancelled by user';
      cancelledJob.completedAt = new Date().toISOString();
      this.history.push(cancelledJob);
      logger.info(`Cancelled job [${jobId}] from queue.`);
      eventEmitter.emit('job:failed', cancelledJob);
      eventEmitter.emit('queue:size', this.printerId, this.jobs.length);
      return true;
    }
    return false;
  }

  clear() {
    logger.info(`Clearing all pending jobs for printer [${this.printerId}].`);
    this.jobs = [];
    eventEmitter.emit('queue:size', this.printerId, 0);
  }

  getJobs(): PrintJob[] {
    return [...this.jobs];
  }

  getHistory(): PrintJob[] {
    return [...this.history];
  }

  getQueueSize(): number {
    return this.jobs.length;
  }

  private async processNext() {
    if (this.isProcessing || this.isPaused || this.jobs.length === 0) {
      return;
    }

    this.isProcessing = true;
    const job = this.jobs[0];

    try {
      job.status = 'processing';
      job.startedAt = new Date().toISOString();
      eventEmitter.emit('job:started', job);

      let printBytes: Buffer;
      if (Buffer.isBuffer(job.content)) {
        printBytes = job.content;
      } else if (typeof job.content === 'string') {
        printBytes = Buffer.from(job.content, 'base64');
      } else if (job.content && job.content.type === 'Buffer' && Array.isArray(job.content.data)) {
        printBytes = Buffer.from(job.content.data);
      } else {
        throw new Error('Unsupported job content format. Content must be a Buffer or Base64 string.');
      }

      logger.info(`Processing print job [${job.id}] for printer [${this.printerId}]. Sending ${printBytes.length} bytes.`);
      
      await this.driver.sendRaw(printBytes);

      job.status = 'completed';
      job.completedAt = new Date().toISOString();
      if (job.startedAt) {
        job.duration = new Date(job.completedAt).getTime() - new Date(job.startedAt).getTime();
      }

      this.jobs.shift();
      this.history.push(job);
      logger.info(`Successfully completed print job [${job.id}]`);
      eventEmitter.emit('job:completed', job);
      eventEmitter.emit('queue:size', this.printerId, this.jobs.length);

      this.isProcessing = false;
      this.processNext();
    } catch (err: any) {
      logger.error(`Error printing job [${job.id}] on printer [${this.printerId}]:`, err);
      job.attempts++;
      job.errorMessage = err.message;

      if (job.attempts < this.maxRetries) {
        job.status = 'retrying';
        logger.info(`Retrying job [${job.id}] in ${this.retryDelayMs}ms. Attempt ${job.attempts}/${this.maxRetries}`);
        eventEmitter.emit('job:retrying', job);

        setTimeout(() => {
          this.isProcessing = false;
          this.processNext();
        }, this.retryDelayMs);
      } else {
        job.status = 'failed';
        job.completedAt = new Date().toISOString();
        if (job.startedAt) {
          job.duration = new Date(job.completedAt).getTime() - new Date(job.startedAt).getTime();
        }

        this.jobs.shift();
        this.history.push(job);
        logger.error(`Print job [${job.id}] failed after ${this.maxRetries} attempts.`);
        eventEmitter.emit('job:failed', job);
        eventEmitter.emit('queue:size', this.printerId, this.jobs.length);

        this.isProcessing = false;
        this.processNext();
      }
    }
  }
}
