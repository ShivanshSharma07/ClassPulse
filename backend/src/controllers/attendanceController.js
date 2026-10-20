import { classpulseStore } from '../store/classpulseStore.js';

export async function getSessionAttendance(req, res) {
  try {
    const sessionId = parseInt(req.params.id, 10);
    if (isNaN(sessionId)) {
      res.status(400).json({ success: false, error: 'Invalid session ID.' });
      return;
    }

    const session = classpulseStore.getSessionById(sessionId);
    if (!session) {
      res.status(404).json({ success: false, error: 'Session not found.' });
      return;
    }

    const roster = classpulseStore.getSessionAttendance(sessionId);

    const presentCount = roster.filter((r) => r.status === 'present').length;
    const lateCount = roster.filter((r) => r.status === 'late').length;
    const absentCount = roster.filter((r) => r.status === 'absent').length;
    const unmarkedCount = roster.filter((r) => r.status === 'unmarked').length;

    res.status(200).json({
      success: true,
      sessionId,
      sessionTitle: session.title,
      summary: {
        totalStudents: roster.length,
        presentCount,
        lateCount,
        absentCount,
        unmarkedCount,
        attendanceRate: roster.length > 0 ? Math.round(((presentCount + lateCount * 0.8) / roster.length) * 100) : 0,
      },
      roster,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function markAttendance(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can record attendance.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    const { studentId, status } = req.body;

    if (!studentId || isNaN(parseInt(studentId, 10))) {
      res.status(400).json({ success: false, error: 'Valid studentId is required.' });
      return;
    }

    const validStatuses = ['present', 'absent', 'late'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({
        success: false,
        error: `Invalid status '${status}'. Must be one of: ${validStatuses.join(', ')}`,
      });
      return;
    }

    const record = classpulseStore.markAttendance(sessionId, parseInt(studentId, 10), status);

    res.status(200).json({
      success: true,
      message: 'Attendance recorded successfully.',
      record,
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}

export async function batchMarkAttendance(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can record batch attendance.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    const { updates } = req.body;

    if (!Array.isArray(updates) || updates.length === 0) {
      res.status(400).json({ success: false, error: 'Expected an array of attendance updates.' });
      return;
    }

    const results = [];
    for (const item of updates) {
      if (item.studentId && ['present', 'absent', 'late'].includes(item.status)) {
        const rec = classpulseStore.markAttendance(sessionId, item.studentId, item.status);
        results.push(rec);
      }
    }

    res.status(200).json({
      success: true,
      message: `Batch attendance updated for ${results.length} students.`,
      recordsCount: results.length,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function getStudentAttendance(req, res) {
  try {
    const studentIdParam = req.params.studentId ? parseInt(req.params.studentId, 10) : req.user?.id;

    if (!studentIdParam || isNaN(studentIdParam)) {
      res.status(400).json({ success: false, error: 'Valid student ID is required.' });
      return;
    }

    if (req.user?.role === 'student' && req.user.id !== studentIdParam) {
      res.status(403).json({ success: false, error: 'Students are only permitted to view their own attendance.' });
      return;
    }

    const stats = classpulseStore.getStudentAttendanceStats(studentIdParam);

    res.status(200).json({
      success: true,
      studentId: studentIdParam,
      stats,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}
