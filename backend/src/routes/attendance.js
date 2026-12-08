import { Router } from 'express';
import {
  getSessionAttendance,
  markAttendance,
  studentCheckIn,
  batchMarkAttendance,
  getAttendanceAudit,
  getStudentAttendance,
} from '../controllers/attendanceController.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/session/:id', authenticateToken, requireRole('teacher'), getSessionAttendance);
router.post('/session/:id', authenticateToken, requireRole('teacher'), markAttendance);
router.post('/session/:id/batch', authenticateToken, requireRole('teacher'), batchMarkAttendance);
router.get('/session/:id/audit', authenticateToken, requireRole('teacher'), getAttendanceAudit);
router.post('/session/:id/checkin', authenticateToken, requireRole('student'), studentCheckIn);
router.get('/student/:studentId?', authenticateToken, getStudentAttendance);

export default router;
