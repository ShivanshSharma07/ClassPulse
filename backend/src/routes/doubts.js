import { Router } from 'express';
import { getSessionDoubts, createDoubt, resolveDoubt } from '../controllers/doubtController.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/session/:id', authenticateToken, getSessionDoubts);
router.post('/session/:id', authenticateToken, requireRole('student'), createDoubt);
router.patch('/:id/resolve', authenticateToken, requireRole('teacher'), resolveDoubt);

export default router;
