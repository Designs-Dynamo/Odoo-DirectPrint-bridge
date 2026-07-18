import fs from 'fs';
import path from 'path';
import { ServerConfig } from '../types';
import { Printer } from '../models/printer';
import { logger } from '../utils/logger';
import { eventEmitter } from '../events/event-emitter';

// Path resolver based on build output directory structure (dist/ vs src/)
const configPath = path.resolve(
  fs.existsSync(path.join(__dirname, '../../config.json')) 
    ? path.join(__dirname, '../../config.json') 
    : path.join(__dirname, '../../../config.json')
);

class ConfigManager {
  private config!: ServerConfig;

  constructor() {
    this.load();
    this.watch();
  }

  private load() {
    try {
      if (!fs.existsSync(configPath)) {
        logger.info(`Config file not found at ${configPath}. Creating default config.`);
        const defaultConfig: ServerConfig = {
          server: { host: '127.0.0.1', port: 8080 },
          logging: { level: 'info' },
          retry: 3,
          timeout: 5000,
          printers: []
        };
        const parentDir = path.dirname(configPath);
        if (!fs.existsSync(parentDir)) {
          fs.mkdirSync(parentDir, { recursive: true });
        }
        fs.writeFileSync(configPath, JSON.stringify(defaultConfig, null, 2), 'utf8');
      }

      const raw = fs.readFileSync(configPath, 'utf8');
      this.config = JSON.parse(raw);
      logger.info('Loaded server config:', { host: this.config.server.host, port: this.config.server.port, path: configPath });
    } catch (err) {
      logger.error('Failed to load config file. Using hardcoded defaults.', err);
      this.config = {
        server: { host: '127.0.0.1', port: 8080 },
        logging: { level: 'info' },
        retry: 3,
        timeout: 5000,
        printers: []
      };
    }
  }

  private watch() {
    try {
      fs.watch(configPath, (eventType) => {
        if (eventType === 'change') {
          logger.info('config.json change detected. Reloading...');
          setTimeout(() => {
            this.load();
            eventEmitter.emit('config:updated');
          }, 200);
        }
      });
    } catch (err) {
      logger.warn('Failed to watch config.json for changes. Auto-reload is disabled.', err);
    }
  }

  getConfig(): ServerConfig {
    return this.config;
  }

  getPrinters(): Printer[] {
    return this.config.printers || [];
  }

  getRetryLimit(): number {
    return this.config.retry ?? 3;
  }

  getTimeout(): number {
    return this.config.timeout ?? 5000;
  }

  async saveConfig(newConfig: ServerConfig) {
    try {
      this.config = newConfig;
      fs.writeFileSync(configPath, JSON.stringify(newConfig, null, 2), 'utf8');
      logger.info('Saved updated config.json');
      eventEmitter.emit('config:updated');
    } catch (err) {
      logger.error('Failed to save config.json:', err);
      throw err;
    }
  }

  async addPrinter(printer: Printer) {
    const config = this.getConfig();
    config.printers = config.printers || [];
    
    const idx = config.printers.findIndex(p => p.id === printer.id);
    if (idx !== -1) {
      config.printers[idx] = printer;
    } else {
      config.printers.push(printer);
    }

    await this.saveConfig(config);
  }

  async removePrinter(printerId: string) {
    const config = this.getConfig();
    config.printers = (config.printers || []).filter(p => p.id !== printerId);
    await this.saveConfig(config);
  }
}

export const configManager = new ConfigManager();
export default configManager;
