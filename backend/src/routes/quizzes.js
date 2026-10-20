import { Router } from 'express';
import { getSessionQuizzes, createQuiz, submitQuiz } from '../controllers/quizController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

router.get('/session/:id', authenticateToken, getSessionQuizzes);
router.post('/session/:id', authenticateToken, createQuiz);
router.post('/:id/submit', authenticateToken, submitQuiz);

export default router;
