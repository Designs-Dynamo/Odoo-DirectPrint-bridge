import { EventEmitter } from 'events';
import { Printer } from '../models/printer';
import { PrintJob } from '../models/job';

type AppEvents = {
  'printer:status': (printer: Printer) => void;
  'printer:online': (printer: Printer) => void;
  'printer:offline': (printer: Printer) => void;
  'printer:paper_out': (printer: Printer) => void;
  'printer:error': (printer: Printer, error: string) => void;
  'job:queued': (job: PrintJob) => void;
  'job:started': (job: PrintJob) => void;
  'job:completed': (job: PrintJob) => void;
  'job:failed': (job: PrintJob) => void;
  'job:retrying': (job: PrintJob) => void;
  'queue:size': (printerId: string, size: number) => void;
  'config:updated': () => void;
};

class TypedEventEmitter extends EventEmitter {
  override emit<K extends keyof AppEvents>(event: K, ...args: Parameters<AppEvents[K]>): boolean {
    return super.emit(event, ...args);
  }

  override on<K extends keyof AppEvents>(event: K, listener: AppEvents[K]): this {
    return super.on(event, listener);
  }

  override once<K extends keyof AppEvents>(event: K, listener: AppEvents[K]): this {
    return super.once(event, listener);
  }

  override off<K extends keyof AppEvents>(event: K, listener: AppEvents[K]): this {
    return super.off(event, listener);
  }
}

export const eventEmitter = new TypedEventEmitter();
export default eventEmitter;
