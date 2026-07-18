import { Server as HttpServer } from 'http';
import { WebSocketServer } from 'ws';
import { handleWsConnection } from '../websocket/ws-handler';
import { logger } from '../utils/logger';

class WsServer {
  private wss: WebSocketServer | null = null;

  initialize(server: HttpServer) {
    logger.info('Initializing WebSocket Server...');
    this.wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (request, socket, head) => {
      const remoteIp = request.socket.remoteAddress;

      const isLocalhost = 
        remoteIp === '127.0.0.1' || 
        remoteIp === '::1' || 
        remoteIp === '::ffff:127.0.0.1' ||
        remoteIp === 'localhost';

      if (!isLocalhost) {
        logger.warn(`Rejected remote WebSocket connection upgrade attempt from: ${remoteIp}`);
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }

      this.wss?.handleUpgrade(request, socket, head, (ws) => {
        this.wss?.emit('connection', ws, request);
      });
    });

    this.wss.on('connection', (ws, req) => {
      handleWsConnection(ws, req);
    });

    logger.info('WebSocket Server bound to HTTP Upgrade handler.');
  }

  shutdown() {
    if (this.wss) {
      this.wss.close(() => {
        logger.info('WebSocket Server stopped.');
      });
      this.wss = null;
    }
  }
}

export const wsServer = new WsServer();
export default wsServer;
