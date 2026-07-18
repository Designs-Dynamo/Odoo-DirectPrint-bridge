import { execPromise } from '../utils/exec';
import { logger } from '../utils/logger';

export interface DiscoveredPrinter {
  name: string;
  connectionType: 'usb' | 'network' | 'windows' | 'bluetooth';
  details: string;
  address?: string;
}

class PrinterDiscovery {
  async discoverAll(): Promise<DiscoveredPrinter[]> {
    const results: DiscoveredPrinter[] = [];

    try {
      const spooler = await this.discoverWindowsSpooler();
      results.push(...spooler);
    } catch (err: any) {
      logger.warn('Windows Spooler printer discovery failed:', err.message);
    }

    try {
      const bt = await this.discoverBluetoothPorts();
      results.push(...bt);
    } catch (err: any) {
      logger.warn('Bluetooth virtual COM port discovery failed:', err.message);
    }

    try {
      const usb = await this.discoverUsbPrinters();
      results.push(...usb);
    } catch (err: any) {
      logger.warn('USB printer discovery failed:', err.message);
    }

    return results;
  }

  private async discoverWindowsSpooler(): Promise<DiscoveredPrinter[]> {
    logger.info('Querying Windows Spooler printers...');
    const cmd = `powershell -NoProfile -Command "Get-Printer | Select-Object Name, PortName, ShareName, Type | ConvertTo-Json -Compress"`;
    const { stdout } = await execPromise(cmd);
    const cleaned = stdout.trim();
    if (!cleaned) return [];

    try {
      const parsed = JSON.parse(cleaned);
      const items = Array.isArray(parsed) ? parsed : [parsed];

      return items.map((p: any) => ({
        name: p.Name,
        connectionType: 'windows',
        address: p.Name,
        details: `Driver Port: ${p.PortName}, Share: ${p.ShareName || 'No'}, Type: ${p.Type === 1 ? 'Local' : 'Network'}`
      }));
    } catch (err) {
      return [];
    }
  }

  private async discoverBluetoothPorts(): Promise<DiscoveredPrinter[]> {
    logger.info('Querying Bluetooth COM ports...');
    const cmd = `powershell -NoProfile -Command "[System.IO.Ports.SerialPort]::GetPortNames() | ConvertTo-Json -Compress"`;
    const { stdout } = await execPromise(cmd);
    const cleaned = stdout.trim();
    if (!cleaned) return [];

    try {
      const parsed = JSON.parse(cleaned);
      const ports: string[] = Array.isArray(parsed) ? parsed : [parsed];
      
      return ports.map(port => ({
        name: `Bluetooth Printer (${port})`,
        connectionType: 'bluetooth',
        address: port,
        details: `Virtual Serial COM Port: ${port}`
      }));
    } catch (err) {
      if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
        const port = cleaned.slice(1, -1);
        return [{
          name: `Bluetooth Printer (${port})`,
          connectionType: 'bluetooth',
          address: port,
          details: `Virtual Serial COM Port: ${port}`
        }];
      }
      return [];
    }
  }

  private async discoverUsbPrinters(): Promise<DiscoveredPrinter[]> {
    logger.info('Querying PnP USB printers...');
    const cmd = `powershell -NoProfile -Command "Get-CimInstance Win32_PnPEntity | Where-Object { $_.PNPClass -eq 'Printer' -and $_.DeviceID -like '*USB*' } | Select-Object Name, DeviceID | ConvertTo-Json -Compress"`;
    const { stdout } = await execPromise(cmd);
    const cleaned = stdout.trim();
    if (!cleaned) return [];

    try {
      const parsed = JSON.parse(cleaned);
      const items = Array.isArray(parsed) ? parsed : [parsed];

      return items.map((p: any) => {
        let vid = '0x04b8';
        let pid = '0x0202';
        const vidMatch = p.DeviceID.match(/VID_([0-9a-fA-F]{4})/);
        const pidMatch = p.DeviceID.match(/PID_([0-9a-fA-F]{4})/);
        if (vidMatch) vid = `0x${vidMatch[1].toLowerCase()}`;
        if (pidMatch) pid = `0x${pidMatch[1].toLowerCase()}`;

        return {
          name: p.Name || 'USB Printer',
          connectionType: 'usb',
          address: `${vid}:${pid}`,
          details: `PnP DeviceID: ${p.DeviceID}, VID: ${vid}, PID: ${pid}`
        };
      });
    } catch (err) {
      return [];
    }
  }
}

export const printerDiscovery = new PrinterDiscovery();
export default printerDiscovery;
