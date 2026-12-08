import { Router } from 'express';
import {
  listSessions,
  getSession,
  createSession,
  updateSession,
  updateSessionStatus,
  toggleAttendanceWindow,
  deleteSession,
} from '../controllers/sessionController.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', authenticateToken, listSessions);
router.get('/:id', authenticateToken, getSession);
router.post('/', authenticateToken, requireRole('teacher'), createSession);
router.put('/:id', authenticateToken, requireRole('teacher'), updateSession);
router.patch('/:id/status', authenticateToken, requireRole('teacher'), updateSessionStatus);
router.patch('/:id/attendance-window', authenticateToken, requireRole('teacher'), toggleAttendanceWindow);
router.delete('/:id', authenticateToken, requireRole('teacher'), deleteSession);

export default router;
