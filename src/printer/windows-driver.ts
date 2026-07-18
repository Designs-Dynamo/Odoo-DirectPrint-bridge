import fs from 'fs';
import path from 'path';
import { BasePrinterDriver } from './base-driver';
import { PrinterStatus } from '../models/printer';
import { logger } from '../utils/logger';
import { execPromise } from '../utils/exec';

export class WindowsPrinterDriver extends BasePrinterDriver {
  
  async connect(): Promise<void> {
    try {
      await this.checkStatus();
    } catch (err) {
      // Ignore initial check failures to allow queue retries
    }
  }

  async disconnect(): Promise<void> {
    this.updateStatus('offline');
  }

  async sendRaw(data: Buffer): Promise<void> {
    const printerName = this.printer.queueName || this.printer.name;
    if (!printerName) {
      this.updateStatus('error', 'Printer queue name not specified');
      throw new Error('Printer queue name not specified');
    }

    this.updateStatus('printing');

    const tempDir = path.join(__dirname, '../../logs');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
    const tempFile = path.join(tempDir, `print_job_${Date.now()}.bin`);
    fs.writeFileSync(tempFile, data);

    let scriptFile: string | undefined = undefined;

    try {
      const psScript = `
$env:TEMP = "${tempDir.replace(/\\/g, '\\\\')}"
$env:TMP = "${tempDir.replace(/\\/g, '\\\\')}"
$Signature = @'
[DllImport("winspool.drv", CharSet = CharSet.Auto, SetLastError = true)]
public static extern bool OpenPrinter(string pPrinterName, out IntPtr phPrinter, IntPtr pDefault);

[DllImport("winspool.drv", CharSet = CharSet.Auto, SetLastError = true)]
public static extern bool StartDocPrinter(IntPtr hPrinter, int Level, [In, MarshalAs(UnmanagedType.LPStruct)] DOC_INFO_1 pDocInfo);

[DllImport("winspool.drv", CharSet = CharSet.Auto, SetLastError = true)]
public static extern bool StartPagePrinter(IntPtr hPrinter);

[DllImport("winspool.drv", CharSet = CharSet.Auto, SetLastError = true)]
public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBuf, int cbBuf, out int pcWritten);

[DllImport("winspool.drv", CharSet = CharSet.Auto, SetLastError = true)]
public static extern bool EndPagePrinter(IntPtr hPrinter);

[DllImport("winspool.drv", CharSet = CharSet.Auto, SetLastError = true)]
public static extern bool EndDocPrinter(IntPtr hPrinter);

[DllImport("winspool.drv", CharSet = CharSet.Auto, SetLastError = true)]
public static extern bool ClosePrinter(IntPtr hPrinter);

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
public class DOC_INFO_1 {
    public string pDocName;
    public string pOutputFile;
    public string pDatatype;
}
'@

Add-Type -MemberDefinition $Signature -Name "Win32Printer" -Namespace "Win32"

$PrinterName = "${printerName.replace(/"/g, '\\"')}"
$FilePath = "${tempFile.replace(/\\/g, '\\\\')}"

if (-not (Test-Path $FilePath)) {
    Write-Error "Temp file not found: $FilePath"
    exit 1
}

$Bytes = [System.IO.File]::ReadAllBytes($FilePath)
$hPrinter = [IntPtr]::Zero

if (-not [Win32.Win32Printer]::OpenPrinter($PrinterName, [ref]$hPrinter, [IntPtr]::Zero)) {
    Write-Error "Failed to open printer '$PrinterName'."
    exit 2
}

try {
    $DocInfo = New-Object Win32.Win32Printer+DOC_INFO_1
    $DocInfo.pDocName = "Odoo Raw Spool Print"
    $DocInfo.pDatatype = "RAW"

    if ([Win32.Win32Printer]::StartDocPrinter($hPrinter, 1, $DocInfo)) {
        [void][Win32.Win32Printer]::StartPagePrinter($hPrinter)
        
        $pUnmanagedBytes = [System.Runtime.InteropServices.Marshal]::AllocHGlobal($Bytes.Length)
        [System.Runtime.InteropServices.Marshal]::Copy($Bytes, 0, $pUnmanagedBytes, $Bytes.Length)
        
        $written = 0
        $success = [Win32.Win32Printer]::WritePrinter($hPrinter, $pUnmanagedBytes, $Bytes.Length, [ref]$written)
        
        [System.Runtime.InteropServices.Marshal]::FreeHGlobal($pUnmanagedBytes)
        
        [void][Win32.Win32Printer]::EndPagePrinter($hPrinter)
        [void][Win32.Win32Printer]::EndDocPrinter($hPrinter)
        
        if (-not $success) {
            Write-Error "Failed to write bytes using WritePrinter API."
            exit 3
        }
    } else {
        Write-Error "Failed to start doc printer."
        exit 4
    }
} finally {
    [void][Win32.Win32Printer]::ClosePrinter($hPrinter)
}
`;

      scriptFile = path.join(tempDir, `print_script_${Date.now()}.ps1`);
      fs.writeFileSync(scriptFile, psScript, 'utf8');
      const execString = `powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptFile}"`;

      logger.info(`Sending job to Windows printer spooler [${printerName}]`);
      await execPromise(execString);
      
      this.updateStatus('online');
    } catch (err: any) {
      logger.error(`PowerShell printing failed for printer [${printerName}]:`, err);
      this.updateStatus('error', err.message);
      throw err;
    } finally {
      try {
        if (fs.existsSync(tempFile)) {
          fs.unlinkSync(tempFile);
        }
      } catch (cleanupErr) {
        logger.error(`Failed to delete temp file ${tempFile}:`, cleanupErr);
      }
      try {
        if (scriptFile && fs.existsSync(scriptFile)) {
          fs.unlinkSync(scriptFile);
        }
      } catch (cleanupErr) {
        logger.error(`Failed to delete temp script file ${scriptFile}:`, cleanupErr);
      }
    }
  }

  async checkStatus(): Promise<PrinterStatus> {
    const printerName = this.printer.queueName || this.printer.name;
    if (!printerName) {
      this.updateStatus('offline');
      return 'offline';
    }

    try {
      const checkCmd = `powershell -NoProfile -Command "Get-Printer -Name '${printerName}' | Select-Object -ExpandProperty PrinterStatus"`;
      const { stdout } = await execPromise(checkCmd);
      const output = stdout.trim().toLowerCase();

      if (output.includes('normal') || output.includes('idle')) {
        this.updateStatus('online');
        return 'online';
      } else if (output.includes('offline')) {
        this.updateStatus('offline');
        return 'offline';
      } else {
        this.updateStatus('online');
        return 'online';
      }
    } catch (err) {
      this.updateStatus('offline');
      return 'offline';
    }
  }
}
