import { Router } from 'express';
import {
  getSessionQuizzes,
  createQuiz,
  updateQuizStatus,
  getQuizResults,
  deleteQuiz,
  submitQuiz,
} from '../controllers/quizController.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/session/:id', authenticateToken, getSessionQuizzes);
router.post('/session/:id', authenticateToken, requireRole('teacher'), createQuiz);
router.patch('/:id/status', authenticateToken, requireRole('teacher'), updateQuizStatus);
router.get('/:id/results', authenticateToken, requireRole('teacher'), getQuizResults);
router.delete('/:id', authenticateToken, requireRole('teacher'), deleteQuiz);
router.post('/:id/submit', authenticateToken, requireRole('student'), submitQuiz);

export default router;
