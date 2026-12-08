import { Router } from 'express';
import {
  getSessionPolls,
  createPoll,
  respondToPoll,
  updatePollStatus,
  closePoll,
  deletePoll,
} from '../controllers/pollController.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/session/:id', authenticateToken, getSessionPolls);
router.post('/session/:id', authenticateToken, requireRole('teacher'), createPoll);
router.post('/:id/respond', authenticateToken, requireRole('student'), respondToPoll);
router.patch('/:id/status', authenticateToken, requireRole('teacher'), updatePollStatus);
router.patch('/:id/close', authenticateToken, requireRole('teacher'), closePoll);
router.delete('/:id', authenticateToken, requireRole('teacher'), deletePoll);

export default router;
