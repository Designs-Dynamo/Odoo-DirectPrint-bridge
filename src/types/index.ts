import { Printer } from '../models/printer';

export interface ServerConfig {
  server: {
    host: string;
    port: number;
  };
  logging: {
    level: string;
  };
  retry: number;
  timeout: number;
  printers: Printer[];
}
