import express from 'express';
import http from 'http';
import path from 'path';
import { restrictToLocalhost } from '../middleware/security';
import healthRouter from './routes/health';
import printerRouter from './routes/printer';
import jobRouter from './routes/job';
import apiV1Router from './routes/api-v1';
import { logger } from '../utils/logger';

class ApiServer {
  private app: express.Express;
  private server: http.Server | null = null;

  constructor() {
    this.app = express();
    this.configureMiddleware();
    this.configureRoutes();
  }

  private configureMiddleware() {
    this.app.use((req, res, next) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
      res.setHeader('Access-Control-Allow-Headers', 'X-Requested-With,content-type,Authorization');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
      }
      next();
    });

    this.app.use(restrictToLocalhost);
    this.app.use(express.json({ limit: '50mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '50mb' }));

    const publicPath = path.resolve(
      fsExists(path.join(__dirname, '../public'))
        ? path.join(__dirname, '../public')
        : path.join(__dirname, '../../public')
    );
    this.app.use(express.static(publicPath));
  }

  private configureRoutes() {
    this.app.use('/health', healthRouter);
    this.app.use('/api/v1', apiV1Router);
    this.app.use('/printers', printerRouter);
    this.app.use('/jobs', jobRouter);

    this.app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
      logger.error('Unhandled API Error:', err);
      res.status(500).json({
        error: 'Internal Server Error',
        message: err.message || 'An unexpected error occurred'
      });
    });
  }

  start(host: string, port: number): http.Server {
    this.server = http.createServer(this.app);
    this.server.listen(port, host, () => {
      logger.info(`REST API Server listening on http://${host}:${port}`);
    });
    return this.server;
  }

  stop() {
    if (this.server) {
      this.server.close(() => {
        logger.info('REST API Server stopped.');
      });
      this.server = null;
    }
  }
}

// Simple internal helper to check file existence without throwing
function fsExists(p: string): boolean {
  try {
    const fs = require('fs');
    return fs.existsSync(p);
  } catch (err) {
    return false;
  }
}

export const apiServer = new ApiServer();
export default apiServer;
