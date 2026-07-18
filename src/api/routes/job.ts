import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { PrintJobSchema, PrintJob } from '../../models/job';
import { configManager } from '../../config';
import { queueManager } from '../../services/queue-manager';
import { validateBody } from '../../middleware/validation';
import { formatReceipt } from '../../formatter/receipt';
import { formatKitchenTicket } from '../../formatter/kitchen';
import { bmpToRaster } from '../../formatter/image-helper';
import { EscPosBuilder } from '../../formatter/escpos-builder';
import { logger } from '../../utils/logger';

const router = Router();

router.get('/', (req, res) => {
  const jobs: any[] = [];
  
  for (const [printerId, queue] of queueManager.getAllQueues().entries()) {
    jobs.push(...queue.getJobs().map(j => ({ ...j, printerId })));
    jobs.push(...queue.getHistory().map(j => ({ ...j, printerId })));
  }

  jobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json(jobs);
});

router.post('/', validateBody(PrintJobSchema), async (req, res) => {
  try {
    const jobData: PrintJob = req.body;
    jobData.id = jobData.id || uuidv4();
    jobData.createdAt = new Date().toISOString();
    jobData.attempts = 0;
    jobData.status = 'pending';

    const printers = configManager.getPrinters();
    const printer = printers.find(p => p.id === jobData.printerId);
    if (!printer) {
      return res.status(404).json({ error: 'Not Found', message: `Printer with ID ${jobData.printerId} not found` });
    }

    let finalContent: Buffer;

    switch (jobData.jobType) {
      case 'receipt':
        finalContent = formatReceipt(jobData.content, printer.paperWidth);
        break;

      case 'kitchen':
        finalContent = formatKitchenTicket(jobData.content, printer.paperWidth);
        break;

      case 'raw':
        if (typeof jobData.content !== 'string') {
          return res.status(400).json({ error: 'Bad Request', message: 'Raw content must be a base64 encoded string' });
        }
        finalContent = Buffer.from(jobData.content, 'base64');
        break;

      case 'image':
        if (typeof jobData.content !== 'string') {
          return res.status(400).json({ error: 'Bad Request', message: 'Image content must be a base64 encoded BMP string' });
        }
        const bmpBuffer = Buffer.from(jobData.content, 'base64');
        const { width, height, raster } = bmpToRaster(bmpBuffer);
        const builder = new EscPosBuilder();
        builder.init().align('center').rasterImage(width, height, raster).feed(3).cut();
        finalContent = builder.build();
        break;

      default:
        return res.status(400).json({ error: 'Bad Request', message: `Unsupported jobType: ${jobData.jobType}` });
    }

    jobData.content = finalContent;
    queueManager.enqueueJob(jobData);

    res.status(202).json({
      message: 'Job accepted and enqueued',
      jobId: jobData.id,
      printerId: jobData.printerId,
      status: jobData.status
    });
  } catch (err: any) {
    logger.error('Printing job submission failed:', err);
    res.status(500).json({ error: 'Print submission failed', message: err.message });
  }
});

router.delete('/:id', (req, res) => {
  const jobId = req.params.id;
  let cancelled = false;

  for (const queue of queueManager.getAllQueues().values()) {
    if (queue.cancelJob(jobId)) {
      cancelled = true;
      break;
    }
  }

  if (cancelled) {
    res.json({ message: `Job ${jobId} cancelled successfully` });
  } else {
    res.status(404).json({ error: 'Not Found', message: `Active job with ID ${jobId} not found in any queue` });
  }
});

export default router;
