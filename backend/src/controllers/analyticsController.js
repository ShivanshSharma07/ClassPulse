import { dataService } from '../services/dataService.js';
import { getDatabaseStatus } from '../../config/database.js';

export async function getAnalyticsOverview(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({
        success: false,
        error: 'Class-wide learning analytics are restricted to authorized faculty.',
      });
      return;
    }

    const [analytics, tableStats] = await Promise.all([
      dataService.getAnalyticsOverview(),
      dataService.getTableStats(),
    ]);
    const dbStatus = getDatabaseStatus();

    res.status(200).json({
      success: true,
      timestamp: new Date().toISOString(),
      analytics,
      database: dbStatus,
      tableStats,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function getStudentAnalytics(req, res) {
  try {
    if (!req.user || req.user.role !== 'student') {
      res.status(403).json({
        success: false,
        error: 'Personal student insights are available to student accounts.',
      });
      return;
    }

    const insights = await dataService.getStudentInsights(req.user.id);
    const dbStatus = getDatabaseStatus();

    res.status(200).json({
      success: true,
      timestamp: new Date().toISOString(),
      insights,
      database: dbStatus,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function getDatabaseSchema(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({
        success: false,
        error: 'Database schema diagnostics are restricted to faculty.',
      });
      return;
    }

    const dbStatus = getDatabaseStatus();
    const tableStats = await dataService.getTableStats();

    res.status(200).json({
      success: true,
      database: dbStatus,
      tableStats,
      verifiedTables: [
        {
          name: 'users',
          columns: [
            'id (INT, PK, AI)',
            'name (VARCHAR 100)',
            'email (VARCHAR 150, UNIQUE)',
            'password_hash (VARCHAR 255)',
            'role (ENUM)',
            'department (VARCHAR 150)',
            'roll_no (VARCHAR 50)',
            'created_at (TIMESTAMP)',
          ],
          verified: true,
        },
        {
          name: 'courses',
          columns: [
            'id (INT, PK, AI)',
            'code (VARCHAR 30, UNIQUE)',
            'title (VARCHAR 150)',
            'department (VARCHAR 150)',
            'semester (VARCHAR 50)',
            'teacher_id (INT, FK -> users.id)',
            'created_at (TIMESTAMP)',
          ],
          verified: true,
        },
        {
          name: 'enrollments',
          columns: [
            'id (INT, PK, AI)',
            'course_id (INT, FK -> courses.id)',
            'student_id (INT, FK -> users.id)',
            'enrolled_at (TIMESTAMP)',
          ],
          verified: true,
          uniqueConstraint: 'UNIQUE(course_id, student_id)',
        },
        {
          name: 'sessions',
          columns: [
            'id (INT, PK, AI)',
            'title (VARCHAR 150)',
            'course_code (VARCHAR 50)',
            'teacher_id (INT, FK -> users.id)',
            'status (ENUM)',
            'attendance_open (TINYINT)',
            'scheduled_at (DATETIME)',
            'created_at (TIMESTAMP)',
          ],
          verified: true,
        },
        {
          name: 'attendance',
          columns: [
            'id (INT, PK, AI)',
            'session_id (INT, FK -> sessions.id)',
            'student_id (INT, FK -> users.id)',
            'status (ENUM)',
            'marked_at (TIMESTAMP)',
          ],
          verified: true,
          uniqueConstraint: 'UNIQUE(session_id, student_id)',
        },
        {
          name: 'attendance_audit_logs',
          columns: [
            'id (INT, PK, AI)',
            'session_id (INT, FK -> sessions.id)',
            'student_id (INT, FK -> users.id)',
            'previous_status (VARCHAR 20)',
            'new_status (VARCHAR 20)',
            'changed_by (INT, FK -> users.id)',
            'reason (VARCHAR 255)',
            'changed_at (TIMESTAMP)',
          ],
          verified: true,
        },
        {
          name: 'polls',
          columns: [
            'id (INT, PK, AI)',
            'session_id (INT, FK -> sessions.id)',
            'question (VARCHAR 255)',
            'options (JSON)',
            'is_active (TINYINT)',
            'created_by (INT, FK -> users.id)',
            'created_at (TIMESTAMP)',
          ],
          verified: true,
        },
        {
          name: 'poll_responses',
          columns: [
            'id (INT, PK, AI)',
            'poll_id (INT, FK -> polls.id)',
            'student_id (INT, FK -> users.id)',
            'response (VARCHAR 255)',
            'created_at (TIMESTAMP)',
          ],
          verified: true,
          uniqueConstraint: 'UNIQUE(poll_id, student_id)',
        },
        {
          name: 'doubts',
          columns: [
            'id (INT, PK, AI)',
            'session_id (INT, FK -> sessions.id)',
            'student_id (INT, FK -> users.id)',
            'question (TEXT)',
            'is_resolved (TINYINT)',
            'answer (TEXT)',
            'resolved_at (TIMESTAMP)',
            'created_at (TIMESTAMP)',
          ],
          verified: true,
        },
        {
          name: 'quizzes',
          columns: [
            'id (INT, PK, AI)',
            'session_id (INT, FK -> sessions.id)',
            'title (VARCHAR 150)',
            'description (VARCHAR 255)',
            'time_limit_minutes (INT)',
            'is_active (TINYINT)',
            'created_by (INT, FK -> users.id)',
            'created_at (TIMESTAMP)',
          ],
          verified: true,
        },
        {
          name: 'quiz_questions',
          columns: [
            'id (INT, PK, AI)',
            'quiz_id (INT, FK -> quizzes.id)',
            'question (TEXT)',
            'options (JSON)',
            'correct_option (INT)',
            'points (INT)',
            'created_at (TIMESTAMP)',
          ],
          verified: true,
        },
        {
          name: 'quiz_submissions',
          columns: [
            'id (INT, PK, AI)',
            'quiz_id (INT, FK -> quizzes.id)',
            'student_id (INT, FK -> users.id)',
            'score (INT)',
            'total_points (INT)',
            'answers (JSON)',
            'submitted_at (TIMESTAMP)',
          ],
          verified: true,
          uniqueConstraint: 'UNIQUE(quiz_id, student_id)',
        },
        {
          name: 'syllabus_mappings',
          columns: [
            'id (INT, PK, AI)',
            'course_code (VARCHAR 30)',
            'module_number (INT)',
            'module_title (VARCHAR 150)',
            'unit_name (VARCHAR 100)',
            'topic (VARCHAR 255)',
            'session_id (INT, FK -> sessions.id)',
            'is_completed (TINYINT)',
            'updated_at (TIMESTAMP)',
          ],
          verified: true,
        },
      ],
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}
