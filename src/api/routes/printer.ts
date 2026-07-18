import { Router } from 'express';
import { configManager } from '../../config';
import { queueManager } from '../../services/queue-manager';
import { printerDiscovery } from '../../services/discovery';
import { PrinterSchema, Printer } from '../../models/printer';
import { validateBody } from '../../middleware/validation';
import { logger } from '../../utils/logger';
import { EscPosBuilder } from '../../formatter/escpos-builder';
import { v4 as uuidv4 } from 'uuid';
import { PrintJob } from '../../models/job';

const router = Router();

router.get('/', (req, res) => {
  const printers = configManager.getPrinters();
  const enriched = printers.map(p => {
    const driver = queueManager.getDriver(p.id);
    return {
      ...p,
      status: driver ? p.status : 'offline'
    };
  });
  res.json(enriched);
});

router.post('/discover', async (req, res) => {
  try {
    logger.info('Starting printer discovery via API...');
    const discovered = await printerDiscovery.discoverAll();
    res.json(discovered);
  } catch (err: any) {
    logger.error('Error during printer discovery:', err);
    res.status(500).json({ error: 'Discovery failed', message: err.message });
  }
});

router.post('/', validateBody(PrinterSchema), async (req, res) => {
  try {
    const printer: Printer = req.body;
    if (!printer.id) {
      printer.id = uuidv4();
    }
    printer.lastSeen = new Date().toISOString();
    printer.status = 'offline';

    await configManager.addPrinter(printer);
    res.status(201).json(printer);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to save printer', message: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const id = req.params.id;
    await configManager.removePrinter(id);
    res.json({ message: 'Printer removed successfully', id });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to remove printer', message: err.message });
  }
});

router.post('/test', async (req, res) => {
  try {
    const { printerId } = req.body;
    if (!printerId) {
      return res.status(400).json({ error: 'Bad Request', message: 'printerId is required' });
    }

    const printers = configManager.getPrinters();
    const printer = printers.find(p => p.id === printerId);
    if (!printer) {
      return res.status(404).json({ error: 'Not Found', message: `Printer with ID ${printerId} not found` });
    }

    const builder = new EscPosBuilder();
    builder.init()
      .align('center')
      .bold(true)
      .size(2, 2)
      .textln('TEST PRINT')
      .size(1, 1)
      .bold(false)
      .textln('Odoo POS Printer Bridge')
      .line(printer.paperWidth)
      .align('left')
      .textln(`Printer Name: ${printer.name}`)
      .textln(`Connection: ${printer.connectionType.toUpperCase()}`)
      .textln(`Paper Width: ${printer.paperWidth}mm`)
      .line(printer.paperWidth)
      .align('center')
      .textln('If you can read this, printing is configured correctly!')
      .feed(2)
      .cut();

    const job: PrintJob = {
      id: uuidv4(),
      printerId,
      jobType: 'test',
      content: builder.build(),
      copies: 1,
      attempts: 0,
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    queueManager.enqueueJob(job);

    res.json({ message: 'Test print job enqueued', jobId: job.id });
  } catch (err: any) {
    logger.error('Test print route failed:', err);
    res.status(500).json({ error: 'Test print failed', message: err.message });
  }
});

router.post('/drawer', async (req, res) => {
  try {
    const { printerId } = req.body;
    if (!printerId) {
      return res.status(400).json({ error: 'Bad Request', message: 'printerId is required' });
    }

    const printers = configManager.getPrinters();
    const printer = printers.find(p => p.id === printerId);
    if (!printer) {
      return res.status(404).json({ error: 'Not Found', message: `Printer with ID ${printerId} not found` });
    }

    const builder = new EscPosBuilder();
    builder.init().drawer(2);

    const job: PrintJob = {
      id: uuidv4(),
      printerId,
      jobType: 'drawer',
      content: builder.build(),
      copies: 1,
      attempts: 0,
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    queueManager.enqueueJob(job);

    res.json({ message: 'Cash drawer open command enqueued', jobId: job.id });
  } catch (err: any) {
    logger.error('Drawer open route failed:', err);
    res.status(500).json({ error: 'Drawer open failed', message: err.message });
  }
});

router.post('/restart', (req, res) => {
  res.json({ message: 'Restarting printer bridge service...' });
  logger.info('Restart requested via API. Exiting process...');
  setTimeout(() => {
    process.exit(0);
  }, 1000);
});

export default router;
