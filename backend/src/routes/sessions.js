import { Router } from 'express';
import { listSessions, getSession, createSession, updateSessionStatus } from '../controllers/sessionController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

router.get('/', authenticateToken, listSessions);
router.get('/:id', authenticateToken, getSession);
router.post('/', authenticateToken, createSession);
router.patch('/:id/status', authenticateToken, updateSessionStatus);

export default router;
