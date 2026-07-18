import WebSocket from 'ws';
import { eventEmitter } from '../events/event-emitter';
import { logger } from '../utils/logger';

export function handleWsConnection(ws: WebSocket, req: any) {
  const remoteIp = req.socket.remoteAddress;
  logger.info(`WebSocket connection opened from ${remoteIp}`);

  const send = (type: string, payload: any) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, payload }));
    }
  };

  const onPrinterStatus = (printer: any) => send('printer_status', printer);
  const onPrinterOnline = (printer: any) => send('printer_online', printer);
  const onPrinterOffline = (printer: any) => send('printer_offline', printer);
  const onPaperOut = (printer: any) => send('paper_out', printer);
  const onPrinterError = (printer: any, err: string) => send('printer_error', { printerId: printer.id, error: err });
  const onJobStarted = (job: any) => send('job_started', job);
  const onJobCompleted = (job: any) => send('job_completed', job);
  const onJobFailed = (job: any) => send('job_failed', job);
  const onJobRetrying = (job: any) => send('job_retrying', job);
  const onQueueSize = (printerId: string, size: number) => send('queue_size', { printerId, size });

  eventEmitter.on('printer:status', onPrinterStatus);
  eventEmitter.on('printer:online', onPrinterOnline);
  eventEmitter.on('printer:offline', onPrinterOffline);
  eventEmitter.on('printer:paper_out', onPaperOut);
  eventEmitter.on('printer:error', onPrinterError);
  eventEmitter.on('job:started', onJobStarted);
  eventEmitter.on('job:completed', onJobCompleted);
  eventEmitter.on('job:failed', onJobFailed);
  eventEmitter.on('job:retrying', onJobRetrying);
  eventEmitter.on('queue:size', onQueueSize);

  ws.on('close', () => {
    logger.info(`WebSocket connection closed from ${remoteIp}`);
    eventEmitter.off('printer:status', onPrinterStatus);
    eventEmitter.off('printer:online', onPrinterOnline);
    eventEmitter.off('printer:offline', onPrinterOffline);
    eventEmitter.off('printer:paper_out', onPaperOut);
    eventEmitter.off('printer:error', onPrinterError);
    eventEmitter.off('job:started', onJobStarted);
    eventEmitter.off('job:completed', onJobCompleted);
    eventEmitter.off('job:failed', onJobFailed);
    eventEmitter.off('job:retrying', onJobRetrying);
    eventEmitter.off('queue:size', onQueueSize);
  });

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message.toString());
      if (data.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }));
      }
    } catch (err) {
      logger.error('Error handling WebSocket client message:', err);
    }
  });
}
