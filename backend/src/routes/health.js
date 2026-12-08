import { Router } from 'express';
import { pingDatabase, getDatabaseStatus, isDemoFallbackAllowed } from '../../config/database.js';
import { dataService } from '../services/dataService.js';
import { getSmtpStatus } from '../services/emailService.js';

const router = Router();

router.get('/', async (_req, res) => {
  const livePing = await pingDatabase();
  const dbStatus = getDatabaseStatus();
  const environment = process.env.NODE_ENV || 'development';
  const productionBlocked = !dbStatus.connected && !isDemoFallbackAllowed();

  let tableStats = null;
  if (!productionBlocked) {
    try {
      tableStats = await dataService.getTableStats();
    } catch {
      tableStats = null;
    }
  }

  const httpStatus = productionBlocked ? 503 : 200;

  res.status(httpStatus).json({
    status: productionBlocked ? 'degraded' : 'healthy',
    projectName: 'ClassPulse',
    service: 'ClassPulse Backend API',
    version: '1.0.0',
    environment,
    technologyStack: {
      frontend: 'HTML5, CSS3, Vanilla JS (ES6+)',
      backend: 'Node.js, Express.js, Socket.IO',
      database: 'MySQL 8.0 (mysql2)',
    },
    frontendStatus: 'Connected',
    backendStatus: 'Connected',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database: {
      ...dbStatus,
      livePing,
    },
    email: getSmtpStatus(),
    tables: tableStats,
  });
});

export default router;
