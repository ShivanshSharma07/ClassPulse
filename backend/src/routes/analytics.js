import { Router } from 'express';
import {
  getAnalyticsOverview,
  getStudentAnalytics,
  getDatabaseSchema,
} from '../controllers/analyticsController.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/overview', authenticateToken, requireRole('teacher'), getAnalyticsOverview);
router.get('/student', authenticateToken, requireRole('student'), getStudentAnalytics);
router.get('/schema', authenticateToken, requireRole('teacher'), getDatabaseSchema);

export default router;
