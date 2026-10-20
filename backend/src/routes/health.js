import { Router } from 'express';
import { pingDatabase, getDatabaseStatus } from '../config/db.js';
import { classpulseStore } from '../store/classpulseStore.js';

const router = Router();

router.get('/', async (_req, res) => {
  const ping = await pingDatabase();
  const dbStatus = getDatabaseStatus();
  const tableStats = classpulseStore.getTableStats();

  res.status(200).json({
    status: 'healthy',
    service: 'ClassPulse Backend API',
    version: '1.0.0-MVP',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database: {
      ...dbStatus,
      livePing: ping,
    },
    tables: tableStats,
  });
});

export default router;
