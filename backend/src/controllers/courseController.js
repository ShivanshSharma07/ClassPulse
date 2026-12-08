import { dataService } from '../services/dataService.js';
import { emitToAll } from '../realtime/socket.js';

export async function listCourses(req, res) {
  try {
    const userId = req.user?.role === 'student' ? req.user.id : null;
    const courses = await dataService.getAllCourses(userId);
    res.status(200).json({
      success: true,
      count: courses.length,
      courses,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function createCourse(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only faculty members can create courses.' });
      return;
    }

    const { code, title, department, semester } = req.body || {};
    if (!code || typeof code !== 'string' || code.trim().length < 2 || code.trim().length > 30) {
      res.status(400).json({ success: false, error: 'Course code is required (2–30 characters, e.g., CS405-ML).' });
      return;
    }
    if (!title || typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 150) {
      res.status(400).json({ success: false, error: 'Course title is required (3–150 characters).' });
      return;
    }

    const course = await dataService.createCourse({
      code: code.trim(),
      title: title.trim(),
      department: typeof department === 'string' ? department.trim().slice(0, 150) : 'Computer Science & Engineering',
      semester: typeof semester === 'string' ? semester.trim().slice(0, 50) : 'Semester 6',
      teacher_id: req.user.id,
    });

    emitToAll('course:updated', { action: 'created', course });

    res.status(201).json({
      success: true,
      message: `Course ${course.code} created successfully.`,
      course,
    });
  } catch (err) {
    const status = err.status || (err.message && err.message.includes('already exists') ? 409 : 400);
    res.status(status).json({ success: false, error: err.message });
  }
}

export async function updateCourse(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only faculty members can edit courses.' });
      return;
    }

    const courseId = parseInt(req.params.id, 10);
    if (!Number.isInteger(courseId) || courseId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid course ID.' });
      return;
    }

    const existing = await dataService.getCourseById(courseId);
    if (!existing) {
      res.status(404).json({ success: false, error: 'Course not found.' });
      return;
    }

    if (existing.teacher_id && Number(existing.teacher_id) !== Number(req.user.id)) {
      res.status(403).json({ success: false, error: 'Forbidden: You can only edit courses assigned to you.' });
      return;
    }

    const { title, department, semester } = req.body || {};
    if (title !== undefined && (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 150)) {
      res.status(400).json({ success: false, error: 'Course title must be between 3 and 150 characters.' });
      return;
    }

    const updated = await dataService.updateCourse(courseId, {
      title: typeof title === 'string' ? title.trim() : undefined,
      department: typeof department === 'string' ? department.trim().slice(0, 150) : undefined,
      semester: typeof semester === 'string' ? semester.trim().slice(0, 50) : undefined,
    });

    emitToAll('course:updated', { action: 'updated', course: updated });

    res.status(200).json({
      success: true,
      message: `Course ${updated.code} updated successfully.`,
      course: updated,
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
}

export async function getCourseStudents(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only faculty members can view enrolled course rosters.' });
      return;
    }

    const courseId = parseInt(req.params.id, 10);
    if (!Number.isInteger(courseId) || courseId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid course ID.' });
      return;
    }

    const course = await dataService.getCourseById(courseId);
    if (!course) {
      res.status(404).json({ success: false, error: 'Course not found.' });
      return;
    }

    const students = await dataService.getCourseStudents(courseId);
    res.status(200).json({
      success: true,
      course: { id: course.id, code: course.code, title: course.title },
      count: students.length,
      students,
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
}

export async function enrollInCourse(req, res) {
  try {
    if (!req.user || req.user.role !== 'student') {
      res.status(403).json({ success: false, error: 'Only students can enroll in courses.' });
      return;
    }

    const courseId = parseInt(req.params.id, 10);
    if (!Number.isInteger(courseId) || courseId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid course ID.' });
      return;
    }

    const result = await dataService.enrollStudentInCourse(courseId, req.user.id);
    if (!result.alreadyEnrolled) {
      emitToAll('course:updated', {
        action: 'enrolled',
        courseId,
        studentId: req.user.id,
      });
    }

    res.status(result.alreadyEnrolled ? 200 : 201).json({
      success: true,
      alreadyEnrolled: result.alreadyEnrolled,
      message: result.alreadyEnrolled
        ? `You are already enrolled in ${result.course.code}.`
        : `Successfully enrolled in ${result.course.code} — ${result.course.title}.`,
      course: result.course,
      enrollment: result.enrollment,
    });
  } catch (err) {
    const status = err.message === 'Course not found' ? 404 : 400;
    res.status(status).json({ success: false, error: err.message });
  }
}

export async function listStudentRoster(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only faculty can access the full student roster.' });
      return;
    }

    const students = await dataService.getStudentRoster();
    res.status(200).json({
      success: true,
      count: students.length,
      students,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function getSyllabus(_req, res) {
  try {
    const syllabus = await dataService.getSyllabusMappings();
    res.status(200).json({
      success: true,
      ...syllabus,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function toggleSyllabusTopic(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only faculty can update GSS302 syllabus completion status.' });
      return;
    }

    const topicId = parseInt(req.params.id, 10);
    if (!Number.isInteger(topicId) || topicId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid syllabus topic ID.' });
      return;
    }

    const { is_completed } = req.body || {};
    if (typeof is_completed !== 'boolean') {
      res.status(400).json({ success: false, error: 'Field is_completed (boolean) is required.' });
      return;
    }

    const updated = await dataService.toggleSyllabusTopic(topicId, is_completed);
    if (!updated) {
      res.status(404).json({ success: false, error: 'Syllabus topic not found.' });
      return;
    }

    const syllabus = await dataService.getSyllabusMappings();
    emitToAll('syllabus:updated', { topic: updated, progressPercent: syllabus.progressPercent });

    res.status(200).json({
      success: true,
      message: `Module ${updated.module_number} marked as ${updated.is_completed ? 'Completed' : 'In Progress'}.`,
      topic: updated,
      progressPercent: syllabus.progressPercent,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}
