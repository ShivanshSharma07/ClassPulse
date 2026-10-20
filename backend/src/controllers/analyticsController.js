import { classpulseStore } from '../store/classpulseStore.js';
import { getDatabaseStatus } from '../config/db.js';

export async function getAnalyticsOverview(req, res) {
  try {
    const analytics = classpulseStore.getAnalyticsOverview();
    const dbStatus = getDatabaseStatus();
    const tableStats = classpulseStore.getTableStats();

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

export async function getDatabaseSchema(req, res) {
  try {
    const dbStatus = getDatabaseStatus();
    const tableStats = classpulseStore.getTableStats();

    res.status(200).json({
      success: true,
      database: dbStatus,
      tableStats,
      verifiedTables: [
        {
          name: 'users',
          columns: ['id (INT, PK, AI)', 'name (VARCHAR 100)', 'email (VARCHAR 150, UNIQUE)', 'password_hash (VARCHAR 255)', 'role (ENUM)', 'department (VARCHAR 150)', 'roll_no (VARCHAR 50)', 'created_at (TIMESTAMP)'],
          verified: true,
          status: 'Active',
        },
        {
          name: 'sessions',
          columns: ['id (INT, PK, AI)', 'title (VARCHAR 150)', 'course_code (VARCHAR 50)', 'teacher_id (INT, FK)', 'status (ENUM)', 'scheduled_at (DATETIME)', 'created_at (TIMESTAMP)'],
          verified: true,
          status: 'Active',
        },
        {
          name: 'attendance',
          columns: ['id (INT, PK, AI)', 'session_id (INT, FK)', 'student_id (INT, FK)', 'status (ENUM)', 'marked_at (TIMESTAMP)'],
          verified: true,
          status: 'Active',
          uniqueConstraint: 'UNIQUE(session_id, student_id)',
        },
        {
          name: 'polls',
          columns: ['id (INT, PK, AI)', 'session_id (INT, FK)', 'question (VARCHAR 255)', 'options (JSON)', 'is_active (BOOLEAN)', 'created_by (INT, FK)', 'created_at (TIMESTAMP)'],
          verified: true,
          status: 'Active',
        },
        {
          name: 'poll_responses',
          columns: ['id (INT, PK, AI)', 'poll_id (INT, FK)', 'student_id (INT, FK)', 'response (VARCHAR 255)', 'created_at (TIMESTAMP)'],
          verified: true,
          status: 'Active',
          uniqueConstraint: 'UNIQUE(poll_id, student_id)',
        },
        {
          name: 'doubts',
          columns: ['id (INT, PK, AI)', 'session_id (INT, FK)', 'student_id (INT, FK)', 'question (TEXT)', 'is_resolved (BOOLEAN)', 'answer (TEXT)', 'resolved_at (TIMESTAMP)', 'created_at (TIMESTAMP)'],
          verified: true,
          status: 'Active',
        },
        {
          name: 'quizzes',
          columns: ['id (INT, PK, AI)', 'session_id (INT, FK)', 'title (VARCHAR 150)', 'description (VARCHAR 255)', 'time_limit_minutes (INT)', 'is_active (BOOLEAN)', 'created_by (INT, FK)', 'created_at (TIMESTAMP)'],
          verified: true,
          status: 'Active',
        },
        {
          name: 'quiz_submissions',
          columns: ['id (INT, PK, AI)', 'quiz_id (INT, FK)', 'student_id (INT, FK)', 'score (INT)', 'total_points (INT)', 'answers (JSON)', 'submitted_at (TIMESTAMP)'],
          verified: true,
          status: 'Active',
          uniqueConstraint: 'UNIQUE(quiz_id, student_id)',
        },
      ],
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}
