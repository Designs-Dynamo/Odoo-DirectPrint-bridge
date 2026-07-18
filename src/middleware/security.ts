import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

export function restrictToLocalhost(req: Request, res: Response, next: NextFunction) {
  const remoteIp = req.socket.remoteAddress;

  const isLocalhost = 
    remoteIp === '127.0.0.1' || 
    remoteIp === '::1' || 
    remoteIp === '::ffff:127.0.0.1' ||
    remoteIp === 'localhost';

  if (!isLocalhost) {
    logger.warn(`Rejected unauthorized remote API access attempt from IP: ${remoteIp}`);
    return res.status(403).json({
      error: 'Forbidden',
      message: 'Access is restricted to localhost only.'
    });
  }

  // Validate the request origin if present (to block CSRF from evil websites)
  const origin = req.headers ? req.headers.origin : undefined;
  if (typeof origin === 'string') {
    const isAllowedOrigin = 
      origin.startsWith('chrome-extension://') || 
      origin.endsWith('.odoo.com') || 
      origin.includes('.odoo.com/') ||
      origin === 'null' || // Some extension requests can set origin to null depending on sandbox
      origin.startsWith('http://localhost') || 
      origin.startsWith('http://127.0.0.1');

    if (!isAllowedOrigin) {
      logger.warn(`Rejected unauthorized Origin API access attempt from: ${origin}`);
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Access is restricted to localhost and authorized Chrome Extension origins.'
      });
    }
  }

  next();
}
