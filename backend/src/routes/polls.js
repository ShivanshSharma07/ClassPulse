import { Router } from 'express';
import { getSessionPolls, createPoll, respondToPoll, closePoll } from '../controllers/pollController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

router.get('/session/:id', authenticateToken, getSessionPolls);
router.post('/session/:id', authenticateToken, createPoll);
router.post('/:id/respond', authenticateToken, respondToPoll);
router.patch('/:id/close', authenticateToken, closePoll);

export default router;
