import { EscPosBuilder } from './escpos-builder';

export interface ReceiptItem {
  name: string;
  qty: number;
  rate: number;
  taxPercent: number;
  discountPercent?: number;
  total: number;
}

export interface ReceiptData {
  company: {
    logo?: string;
    name: string;
    gst: string;
    address: string;
    phone: string;
  };
  receiptNumber: string;
  date: string;
  items: ReceiptItem[];
  cgst: number;
  sgst: number;
  roundOff: number;
  grandTotal: number;
  qrCodeData?: string;
  thankYouMessage?: string;
}

export function formatReceipt(data: ReceiptData, paperWidth: 58 | 80 = 80): Buffer {
  const builder = new EscPosBuilder();
  const width = paperWidth === 58 ? 32 : 48;

  builder.init().align('center');

  // Company details
  builder.bold(true).size(2, 2).textln(data.company.name).size(1, 1).bold(false);
  builder.textln(data.company.address);
  builder.textln(`GSTIN: ${data.company.gst}`);
  builder.textln(`Tel: ${data.company.phone}`);
  builder.line(paperWidth);

  builder.align('left');
  builder.textln(`Receipt: ${data.receiptNumber}`);
  builder.textln(`Date: ${data.date}`);
  builder.line(paperWidth);

  // Column Headers
  if (paperWidth === 80) {
    // 80mm: Item (22) Qty (6) Rate (8) Total (12)
    builder.textln(
      formatRow([
        { text: 'Item Description', width: 22, align: 'left' },
        { text: 'Qty', width: 6, align: 'right' },
        { text: 'Rate', width: 8, align: 'right' },
        { text: 'Total', width: 12, align: 'right' }
      ])
    );
  } else {
    // 58mm: Item (12) Qty (4) Rate (6) Total (10)
    builder.textln(
      formatRow([
        { text: 'Item', width: 12, align: 'left' },
        { text: 'Qty', width: 4, align: 'right' },
        { text: 'Rate', width: 6, align: 'right' },
        { text: 'Total', width: 10, align: 'right' }
      ])
    );
  }
  builder.line(paperWidth);

  // Items List
  for (const item of data.items) {
    if (paperWidth === 80) {
      builder.textln(
        formatRow([
          { text: item.name, width: 22, align: 'left' },
          { text: item.qty.toString(), width: 6, align: 'right' },
          { text: item.rate.toFixed(2), width: 8, align: 'right' },
          { text: item.total.toFixed(2), width: 12, align: 'right' }
        ])
      );
      if (item.discountPercent && item.discountPercent > 0) {
        builder.textln(`  * Disc: ${item.discountPercent}%`);
      }
    } else {
      builder.textln(
        formatRow([
          { text: item.name, width: 12, align: 'left' },
          { text: item.qty.toString(), width: 4, align: 'right' },
          { text: item.rate.toFixed(1), width: 6, align: 'right' },
          { text: item.total.toFixed(2), width: 10, align: 'right' }
        ])
      );
    }
  }
  builder.line(paperWidth);

  // Totals
  const rightColWidth = paperWidth === 80 ? 16 : 12;
  const leftColWidth = width - rightColWidth;

  const summary = (label: string, value: number) => {
    builder.textln(
      formatRow([
        { text: label, width: leftColWidth, align: 'left' },
        { text: value.toFixed(2), width: rightColWidth, align: 'right' }
      ])
    );
  };

  summary('CGST Total:', data.cgst);
  summary('SGST Total:', data.sgst);
  if (data.roundOff !== 0) {
    summary('Round Off:', data.roundOff);
  }
  builder.line(paperWidth);

  // Grand Total
  builder.bold(true);
  if (paperWidth === 80) {
    builder.size(2, 2);
    builder.textln(
      formatRow([
        { text: 'TOTAL:', width: 12, align: 'left' },
        { text: `Rs.${data.grandTotal.toFixed(2)}`, width: 12, align: 'right' }
      ])
    );
    builder.size(1, 1);
  } else {
    builder.textln(
      formatRow([
        { text: 'TOTAL:', width: 10, align: 'left' },
        { text: `Rs.${data.grandTotal.toFixed(2)}`, width: 22, align: 'right' }
      ])
    );
  }
  builder.bold(false);
  builder.line(paperWidth);

  // QR Code
  if (data.qrCodeData) {
    builder.align('center').feed(1);
    builder.qr(data.qrCodeData, paperWidth === 80 ? 6 : 4, 'M');
    builder.feed(1);
  }

  // Footer
  builder.align('center');
  builder.textln(data.thankYouMessage || 'Thank you for your purchase!');
  builder.textln('Powered by Odoo Online Bridge');
  builder.feed(3).cut();

  return builder.build();
}

function formatRow(cols: { text: string; width: number; align: 'left' | 'right' }[]): string {
  return cols
    .map(col => {
      let t = col.text;
      if (t.length > col.width) {
        t = t.substring(0, col.width - 1) + '~';
      }
      if (col.align === 'left') {
        return t.padEnd(col.width, ' ');
      } else {
        return t.padStart(col.width, ' ');
      }
    })
    .join('');
}
