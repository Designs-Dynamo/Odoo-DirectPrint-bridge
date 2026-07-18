import { z } from 'zod';

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'retrying';

export interface PrintJob {
  id: string;
  printerId: string;
  orderId?: string;
  jobType: 'receipt' | 'kitchen' | 'raw' | 'image' | 'drawer' | 'test';
  content: any;
  copies: number;
  attempts: number;
  status: JobStatus;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  duration?: number;
  errorMessage?: string;
}

export const PrintJobSchema = z.object({
  id: z.string().uuid().optional(),
  printerId: z.string().uuid(),
  orderId: z.string().optional().nullable(),
  jobType: z.enum(['receipt', 'kitchen', 'raw', 'image', 'drawer', 'test']),
  content: z.any(),
  copies: z.number().int().min(1).default(1),
  attempts: z.number().int().default(0),
  status: z.enum(['pending', 'processing', 'completed', 'failed', 'retrying']).default('pending'),
  createdAt: z.string().datetime().optional(),
  startedAt: z.string().datetime().optional().nullable(),
  completedAt: z.string().datetime().optional().nullable(),
  duration: z.number().int().optional().nullable(),
  errorMessage: z.string().optional().nullable()
});
