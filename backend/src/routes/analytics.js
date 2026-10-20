import { Router } from 'express';
import { getAnalyticsOverview, getDatabaseSchema } from '../controllers/analyticsController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

router.get('/overview', authenticateToken, getAnalyticsOverview);
router.get('/schema', authenticateToken, getDatabaseSchema);

export default router;
