import { Router } from 'express';
import { getSessionDoubts, createDoubt, resolveDoubt } from '../controllers/doubtController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

router.get('/session/:id', authenticateToken, getSessionDoubts);
router.post('/session/:id', authenticateToken, createDoubt);
router.patch('/:id/resolve', authenticateToken, resolveDoubt);

export default router;
