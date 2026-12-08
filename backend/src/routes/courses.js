import { Router } from 'express';
import {
  listCourses,
  createCourse,
  updateCourse,
  getCourseStudents,
  enrollInCourse,
  listStudentRoster,
} from '../controllers/courseController.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', authenticateToken, listCourses);
router.post('/', authenticateToken, requireRole('teacher'), createCourse);
router.get('/roster/students', authenticateToken, requireRole('teacher'), listStudentRoster);
router.put('/:id', authenticateToken, requireRole('teacher'), updateCourse);
router.get('/:id/students', authenticateToken, requireRole('teacher'), getCourseStudents);
router.post('/:id/enroll', authenticateToken, requireRole('student'), enrollInCourse);

export default router;
