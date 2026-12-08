import { dataService } from '../services/dataService.js';
import { emitToSession, emitToRole } from '../realtime/socket.js';

export async function getSessionAttendance(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({
        success: false,
        error: 'Only authorized faculty can view the full class attendance roster.',
      });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid session ID.' });
      return;
    }

    const session = await dataService.getSessionById(sessionId);
    if (!session) {
      res.status(404).json({ success: false, error: 'Session not found.' });
      return;
    }

    const roster = await dataService.getSessionAttendance(sessionId);

    const presentCount = roster.filter((r) => r.status === 'present').length;
    const lateCount = roster.filter((r) => r.status === 'late').length;
    const absentCount = roster.filter((r) => r.status === 'absent').length;
    const unmarkedCount = roster.filter((r) => r.status === 'unmarked').length;

    res.status(200).json({
      success: true,
      sessionId,
      sessionTitle: session.title,
      courseCode: session.course_code,
      sessionStatus: session.status,
      attendanceOpen: Boolean(session.attendance_open),
      summary: {
        totalStudents: roster.length,
        presentCount,
        lateCount,
        absentCount,
        unmarkedCount,
        attendanceRate:
          roster.length > 0 ? Math.round(((presentCount + lateCount * 0.8) / roster.length) * 100) : 0,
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
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid session ID.' });
      return;
    }

    const { studentId, status, reason } = req.body || {};
    const parsedStudentId = parseInt(studentId, 10);
    if (!Number.isInteger(parsedStudentId) || parsedStudentId <= 0) {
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

    const cleanReason = typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 255) : null;
    const record = await dataService.markAttendance(sessionId, parsedStudentId, status, req.user.id, cleanReason);

    const payload = { sessionId, studentId: parsedStudentId, status, source: 'faculty' };
    emitToSession(sessionId, 'attendance:updated', payload);
    emitToRole('teacher', 'attendance:updated', payload);

    res.status(200).json({
      success: true,
      message: 'Attendance recorded successfully.',
      record,
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}

export async function studentCheckIn(req, res) {
  try {
    if (!req.user || req.user.role !== 'student') {
      res.status(403).json({ success: false, error: 'Only enrolled students can perform self check-in.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid session ID.' });
      return;
    }

    const record = await dataService.checkInAttendance(sessionId, req.user.id);

    const payload = {
      sessionId,
      studentId: req.user.id,
      studentName: req.user.name,
      status: record.status,
      source: 'student_checkin',
    };
    emitToSession(sessionId, 'attendance:updated', payload);
    emitToRole('teacher', 'attendance:updated', payload);

    res.status(201).json({
      success: true,
      message: 'Attendance checked in successfully! Marked as Present.',
      record,
    });
  } catch (err) {
    const status = err.status || (err.message === 'Session not found' ? 404 : 400);
    res.status(status).json({ success: false, error: err.message });
  }
}

export async function batchMarkAttendance(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can record batch attendance.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid session ID.' });
      return;
    }

    const { updates } = req.body || {};
    if (!Array.isArray(updates) || updates.length === 0) {
      res.status(400).json({ success: false, error: 'Expected a non-empty array of attendance updates.' });
      return;
    }

    const recordsCount = await dataService.batchMarkAttendance(sessionId, updates, req.user.id);

    const payload = { sessionId, recordsCount, source: 'batch' };
    emitToSession(sessionId, 'attendance:updated', payload);
    emitToRole('teacher', 'attendance:updated', payload);

    res.status(200).json({
      success: true,
      message: `Batch attendance updated for ${recordsCount} students.`,
      recordsCount,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function getAttendanceAudit(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only faculty can view attendance modification audit logs.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid session ID.' });
      return;
    }

    const logs = await dataService.getAttendanceAuditLogs(sessionId);
    res.status(200).json({
      success: true,
      sessionId,
      count: logs.length,
      logs,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function getStudentAttendance(req, res) {
  try {
    const studentIdParam = req.params.studentId
      ? parseInt(req.params.studentId, 10)
      : req.user?.id;

    if (!Number.isInteger(studentIdParam) || studentIdParam <= 0) {
      res.status(400).json({ success: false, error: 'Valid student ID is required.' });
      return;
    }

    if (req.user?.role === 'student' && req.user.id !== studentIdParam) {
      res.status(403).json({
        success: false,
        error: 'Students are only permitted to view their own attendance.',
      });
      return;
    }

    const stats = await dataService.getStudentAttendanceStats(studentIdParam);

    res.status(200).json({
      success: true,
      studentId: studentIdParam,
      stats,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}
