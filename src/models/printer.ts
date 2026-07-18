import { z } from 'zod';

export type PrinterConnectionType = 'usb' | 'network' | 'windows' | 'bluetooth';

export type PrinterStatus = 'online' | 'offline' | 'error' | 'printing';

export interface Printer {
  id: string;
  name: string;
  type: string;
  connectionType: PrinterConnectionType;
  ip?: string;
  port?: number;
  queueName?: string;
  usbVendorId?: string;
  usbProductId?: string;
  paperWidth: 58 | 80;
  copies: number;
  enabled: boolean;
  cashDrawer: boolean;
  categories: string[];
  priority: number;
  status: PrinterStatus;
  lastSeen: string;
}

export const PrinterSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1),
  type: z.string().default('escpos'),
  connectionType: z.enum(['usb', 'network', 'windows', 'bluetooth']),
  ip: z.string().ip().optional().nullable(),
  port: z.number().int().min(1).max(65535).optional().nullable(),
  queueName: z.string().optional().nullable(),
  usbVendorId: z.string().regex(/^0x[0-9a-fA-F]{4}$/, 'Invalid USB Hex Vendor ID').optional().nullable(),
  usbProductId: z.string().regex(/^0x[0-9a-fA-F]{4}$/, 'Invalid USB Hex Product ID').optional().nullable(),
  paperWidth: z.union([z.literal(58), z.literal(80)]).default(80),
  copies: z.number().int().min(1).default(1),
  enabled: z.boolean().default(true),
  cashDrawer: z.boolean().default(false),
  categories: z.array(z.string()).default([]),
  priority: z.number().int().default(1),
  status: z.enum(['online', 'offline', 'error', 'printing']).default('offline'),
  lastSeen: z.string().datetime().optional()
});
