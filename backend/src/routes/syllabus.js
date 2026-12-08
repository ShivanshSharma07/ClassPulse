import { Router } from 'express';
import { getSyllabus, toggleSyllabusTopic } from '../controllers/courseController.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', authenticateToken, getSyllabus);
router.patch('/:id', authenticateToken, requireRole('teacher'), toggleSyllabusTopic);

export default router;
