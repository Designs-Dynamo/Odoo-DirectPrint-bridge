import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { configManager } from '../../config';
import { queueManager } from '../../services/queue-manager';
import { formatReceipt, ReceiptData } from '../../formatter/receipt';
import { formatKitchenTicket, KitchenData } from '../../formatter/kitchen';
import { EscPosBuilder } from '../../formatter/escpos-builder';
import { logger } from '../../utils/logger';
import { printerDiscovery } from '../../services/discovery';
import { Printer } from '../../models/printer';

const router = Router();

// GET /api/v1/printers
router.get('/printers', (req, res) => {
  try {
    const printers = configManager.getPrinters().map(p => {
      const driver = queueManager.getDriver(p.id);
      return {
        id: p.id,
        name: p.name,
        connectionType: p.connectionType,
        ip: p.ip || '',
        port: p.port || 9100,
        queueName: p.queueName || '',
        paperWidth: p.paperWidth,
        copies: p.copies,
        enabled: p.enabled,
        categories: p.categories,
        status: driver ? p.status : 'offline'
      };
    });
    res.json(printers);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch printers', message: err.message });
  }
});

// GET /api/v1/jobs
router.get('/jobs', (req, res) => {
  try {
    const jobs: any[] = [];
    for (const [printerId, queue] of queueManager.getAllQueues().entries()) {
      jobs.push(...queue.getJobs().map(j => ({ ...j, printerId })));
      jobs.push(...queue.getHistory().map(j => ({ ...j, printerId })));
    }
    jobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json(jobs);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch jobs', message: err.message });
  }
});

// GET /api/v1/status
router.get('/status', (req, res) => {
  try {
    const statuses = configManager.getPrinters().map(p => {
      const driver = queueManager.getDriver(p.id);
      return {
        id: p.id,
        name: p.name,
        status: driver ? p.status : 'offline'
      };
    });
    res.json({ printers: statuses });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch statuses', message: err.message });
  }
});

// POST /api/v1/test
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
      .textln(printer.name)
      .line(printer.paperWidth)
      .textln('If you can read this, printing works!')
      .feed(2)
      .cut();

    const job = {
      id: uuidv4(),
      printerId,
      jobType: 'test' as const,
      content: builder.build(),
      copies: 1,
      attempts: 0,
      status: 'pending' as const,
      createdAt: new Date().toISOString()
    };

    queueManager.enqueueJob(job);
    res.json({ success: true, jobId: job.id });
  } catch (err: any) {
    res.status(500).json({ error: 'Test print failed', message: err.message });
  }
});

// POST /api/v1/discover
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

// POST /api/v1/orders
router.post('/orders', async (req, res) => {
  try {
    const orderData = req.body;
    if (!orderData || !orderData.lines || !Array.isArray(orderData.lines)) {
      return res.status(400).json({ error: 'Bad Request', message: 'Invalid order structure' });
    }

    logger.info(`Received order: ${orderData.orderNumber || orderData.orderId}`);

    const printers = configManager.getPrinters().filter(p => p.enabled);
    if (printers.length === 0) {
      return res.status(500).json({ error: 'Error', message: 'No enabled printers found in local configuration' });
    }

    // 1. Identify Receipt Printers
    // A receipt printer is either named 'receipt' or has 'receipt' in its categories list.
    // If no printer matches, default to the first printer.
    let receiptPrinters = printers.filter(
      p => p.categories.includes('receipt') || p.name.toLowerCase().includes('receipt')
    );
    if (receiptPrinters.length === 0) {
      receiptPrinters = [printers[0]]; // fallback
    }

    // 2. Perform Category Routing for Kitchen Order Tickets (KOTs)
    // Group line items by target kitchen printers
    const kitchenPrintJobs = new Map<string, { printer: Printer; lines: any[] }>();

    for (const line of orderData.lines) {
      // Find matching kitchen printers for the line's categories
      let matchedPrinters = printers.filter(p => {
        // Exclude receipt-only printers from kitchen routing
        if (p.categories.includes('receipt') && !p.categories.includes('kitchen')) {
          return false;
        }
        
        // Match by category ID or category name
        return line.categories.some((catId: any) => 
          p.categories.includes(String(catId)) || 
          p.categories.includes(line.categoryName)
        );
      });

      // Fallback: If no specific printer matches, route to default kitchen printer
      if (matchedPrinters.length === 0) {
        matchedPrinters = printers.filter(
          p => p.categories.includes('kitchen') || p.name.toLowerCase().includes('kitchen')
        );
      }

      // Append item to each matched printer queue dataset
      for (const printer of matchedPrinters) {
        if (!kitchenPrintJobs.has(printer.id)) {
          kitchenPrintJobs.set(printer.id, { printer, lines: [] });
        }
        kitchenPrintJobs.get(printer.id)!.lines.push(line);
      }
    }

    const submittedJobIds: string[] = [];

    // 3. Dispatch Kitchen Tickets (KOTs)
    for (const [printerId, job] of kitchenPrintJobs.entries()) {
      const mappedKotData: KitchenData = {
        storeName: orderData.storeName || orderData.company?.name || 'Odoo Store',
        orderNumber: orderData.orderNumber || orderData.orderId,
        kitchenName: job.printer.name,
        date: orderData.date,
        time: orderData.time,
        cashier: orderData.cashier,
        table: orderData.tableName ? `${orderData.floorName ? orderData.floorName + ' ' : ''}${orderData.tableName}` : '',
        orderType: orderData.orderType || 'Dine-In',
        items: job.lines.map(l => ({
          name: l.productName,
          qty: l.qty,
          remarks: l.note
        }))
      };

      const formattedKot = formatKitchenTicket(mappedKotData, job.printer.paperWidth);
      const kotJob = {
        id: uuidv4(),
        printerId,
        jobType: 'kitchen' as const,
        content: formattedKot,
        copies: job.printer.copies || 1,
        attempts: 0,
        status: 'pending' as const,
        createdAt: new Date().toISOString()
      };

      queueManager.enqueueJob(kotJob);
      submittedJobIds.push(kotJob.id);
      logger.info(`Enqueued KOT job [${kotJob.id}] for kitchen printer: ${job.printer.name}`);
    }

    // 4. Dispatch Customer Receipts
    for (const printer of receiptPrinters) {
      const mappedReceiptData: ReceiptData = {
        company: {
          name: orderData.company?.name || orderData.storeName || 'Odoo Store',
          address: orderData.company?.address || orderData.storeAddress || '',
          gst: orderData.company?.gst || orderData.gstNumber || '',
          phone: orderData.company?.phone || orderData.phone || ''
        },
        receiptNumber: orderData.receiptNumber || orderData.orderNumber || orderData.orderId,
        date: `${orderData.date} ${orderData.time}`.trim(),
        items: orderData.lines.map((l: any) => ({
          name: l.productName,
          qty: l.qty,
          rate: l.unitPrice,
          taxPercent: 0,
          discountPercent: l.discount,
          total: l.subtotal
        })),
        cgst: Number(orderData.taxTotal) / 2 || 0,
        sgst: Number(orderData.taxTotal) / 2 || 0,
        roundOff: Number(orderData.roundOff) || 0,
        grandTotal: Number(orderData.grandTotal) || 0,
        qrCodeData: orderData.qrCodeData || orderData.orderNumber || '',
        thankYouMessage: 'Thank you for shopping!'
      };

      const formattedReceipt = formatReceipt(mappedReceiptData, printer.paperWidth);
      const receiptJob = {
        id: uuidv4(),
        printerId: printer.id,
        jobType: 'receipt' as const,
        content: formattedReceipt,
        copies: printer.copies || 1,
        attempts: 0,
        status: 'pending' as const,
        createdAt: new Date().toISOString()
      };

      queueManager.enqueueJob(receiptJob);
      submittedJobIds.push(receiptJob.id);
      logger.info(`Enqueued Receipt job [${receiptJob.id}] for printer: ${printer.name}`);
    }

    res.json({ success: true, jobIds: submittedJobIds });
  } catch (err: any) {
    logger.error('Order printing submission failed:', err);
    res.status(500).json({ error: 'Order print submission failed', message: err.message });
  }
});

export default router;
