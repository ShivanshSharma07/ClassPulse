import { Router } from 'express';
import {
  getSessionAttendance,
  markAttendance,
  batchMarkAttendance,
  getStudentAttendance,
} from '../controllers/attendanceController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

router.get('/session/:id', authenticateToken, getSessionAttendance);
router.post('/session/:id', authenticateToken, markAttendance);
router.post('/session/:id/batch', authenticateToken, batchMarkAttendance);
router.get('/student/:studentId?', authenticateToken, getStudentAttendance);

export default router;
