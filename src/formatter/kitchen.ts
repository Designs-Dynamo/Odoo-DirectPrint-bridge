import { EscPosBuilder } from './escpos-builder';

export interface KitchenItem {
  name: string;
  qty: number;
  remarks?: string;
}

export interface KitchenData {
  storeName: string;
  orderNumber: string;
  kitchenName: string;
  date: string;
  time: string;
  cashier: string;
  table?: string;
  orderType: string;
  items: KitchenItem[];
}

export function formatKitchenTicket(data: KitchenData, paperWidth: 58 | 80 = 80): Buffer {
  const builder = new EscPosBuilder();

  builder.init().align('center');

  // Kitchen Header
  builder.bold(true).size(2, 2).textln(`*** ${data.kitchenName.toUpperCase()} ***`).size(1, 1).bold(false);
  builder.textln(data.storeName);
  builder.doubleLine(paperWidth);

  // Order Details
  builder.align('left');
  builder.bold(true).size(2, 2).textln(`ORDER #${data.orderNumber}`).size(1, 1).bold(false);
  builder.textln(`Date: ${data.date}  Time: ${data.time}`);
  builder.textln(`Cashier: ${data.cashier}`);
  if (data.table) {
    builder.bold(true).size(2, 1).textln(`Table: ${data.table}`).size(1, 1).bold(false);
  }
  builder.textln(`Type: ${data.orderType.toUpperCase()}`);
  builder.doubleLine(paperWidth);

  // Items List
  for (const item of data.items) {
    builder.bold(true).size(2, 1);
    const qtyStr = `${item.qty}x `.padEnd(4, ' ');
    builder.textln(`${qtyStr}${item.name}`);
    builder.size(1, 1).bold(false);

    if (item.remarks) {
      builder.textln(`  * REMARK: ${item.remarks}`);
    }
    builder.line(paperWidth);
  }

  builder.align('center');
  builder.textln(`-- End of Ticket #${data.orderNumber} --`);
  builder.feed(3).cut();

  return builder.build();
}
