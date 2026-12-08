import { dataService } from '../services/dataService.js';
import { emitToAll, emitToSession } from '../realtime/socket.js';

export async function listSessions(req, res) {
  try {
    const sessions = await dataService.getAllSessions(req.user);
    res.status(200).json({ success: true, count: sessions.length, sessions });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function getSession(req, res) {
  try {
    const sessionId = parseInt(req.params.id, 10);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid session ID parameter.' });
      return;
    }

    const access = await dataService.canUserAccessSession(req.user, sessionId);
    if (!access.allowed) {
      res.status(access.status || 403).json({
        success: false,
        error: access.reason || `Access denied to Session #${sessionId}.`,
      });
      return;
    }

    const session = access.session;
    const currentUserId = req.user?.id;
    const [polls, doubts, quizzes] = await Promise.all([
      dataService.getSessionPolls(sessionId, currentUserId),
      dataService.getSessionDoubts(sessionId),
      dataService.getSessionQuizzes(sessionId, req.user),
    ]);

    res.status(200).json({
      success: true,
      session: {
        ...session,
        polls,
        doubts,
        quizzes,
      },
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
}

export async function createSession(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only authorized faculty can create classroom sessions.' });
      return;
    }

    const { title, course_code, scheduled_at } = req.body || {};

    if (!title || typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 150) {
      res.status(400).json({ success: false, error: 'Session title is required (3–150 characters).' });
      return;
    }

    if (!course_code || typeof course_code !== 'string' || course_code.trim().length < 2 || course_code.trim().length > 50) {
      res.status(400).json({ success: false, error: 'Valid course code is required (e.g., CS402-AI).' });
      return;
    }

    const dateVal = scheduled_at ? new Date(scheduled_at) : new Date();
    if (Number.isNaN(dateVal.getTime())) {
      res.status(400).json({ success: false, error: 'Invalid scheduled_at datetime format.' });
      return;
    }

    const session = await dataService.createSession({
      title: title.trim(),
      course_code: course_code.trim(),
      teacher_id: req.user.id,
      scheduled_at: dateVal.toISOString(),
    });

    emitToAll('session:updated', { action: 'created', session });

    res.status(201).json({
      success: true,
      message: 'Classroom session created successfully.',
      session,
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
}

export async function updateSession(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only authorized faculty can edit classroom sessions.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid session ID parameter.' });
      return;
    }

    const { title, course_code, scheduled_at } = req.body || {};

    if (title !== undefined && (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 150)) {
      res.status(400).json({ success: false, error: 'Session title must be between 3 and 150 characters.' });
      return;
    }

    if (
      course_code !== undefined &&
      (typeof course_code !== 'string' || course_code.trim().length < 2 || course_code.trim().length > 50)
    ) {
      res.status(400).json({ success: false, error: 'Valid course code is required (2–50 characters).' });
      return;
    }

    let isoDate;
    if (scheduled_at !== undefined) {
      const dateVal = new Date(scheduled_at);
      if (Number.isNaN(dateVal.getTime())) {
        res.status(400).json({ success: false, error: 'Invalid scheduled_at datetime format.' });
        return;
      }
      isoDate = dateVal.toISOString();
    }

    const updated = await dataService.updateSession(sessionId, {
      title: typeof title === 'string' ? title.trim() : undefined,
      course_code: typeof course_code === 'string' ? course_code.trim() : undefined,
      scheduled_at: isoDate,
    });

    if (!updated) {
      res.status(404).json({ success: false, error: 'Session not found.' });
      return;
    }

    emitToAll('session:updated', { action: 'edited', session: updated });

    res.status(200).json({
      success: true,
      message: 'Classroom session updated successfully.',
      session: updated,
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
}

export async function updateSessionStatus(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can change session status.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid session ID parameter.' });
      return;
    }

    const { status } = req.body || {};
    const validStatuses = ['scheduled', 'active', 'completed', 'cancelled'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({
        success: false,
        error: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
      });
      return;
    }

    const updated = await dataService.updateSessionStatus(sessionId, status);
    if (!updated) {
      res.status(404).json({ success: false, error: 'Session not found.' });
      return;
    }

    emitToAll('session:updated', { action: 'status', session: updated });
    emitToSession(sessionId, 'attendance:window', {
      sessionId,
      attendance_open: updated.attendance_open,
      status: updated.status,
    });

    res.status(200).json({
      success: true,
      message: `Session status updated to '${status}'.`,
      session: updated,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function toggleAttendanceWindow(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can open or close attendance check-in.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid session ID parameter.' });
      return;
    }

    const { is_open } = req.body || {};
    if (typeof is_open !== 'boolean') {
      res.status(400).json({ success: false, error: 'Field is_open (boolean) is required.' });
      return;
    }

    const updated = await dataService.setAttendanceWindow(sessionId, is_open);
    if (!updated) {
      res.status(404).json({ success: false, error: 'Session not found.' });
      return;
    }

    emitToAll('session:updated', { action: 'attendance_window', session: updated });
    emitToSession(sessionId, 'attendance:window', {
      sessionId,
      attendance_open: updated.attendance_open,
      status: updated.status,
    });

    res.status(200).json({
      success: true,
      message: `Attendance check-in ${updated.attendance_open ? 'opened' : 'closed'} for ${updated.course_code}.`,
      session: updated,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function deleteSession(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can delete classroom sessions.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid session ID parameter.' });
      return;
    }

    const removed = await dataService.deleteSession(sessionId);
    if (!removed) {
      res.status(404).json({ success: false, error: 'Session not found.' });
      return;
    }

    emitToAll('session:updated', { action: 'deleted', sessionId });

    res.status(200).json({
      success: true,
      message: `Session #${sessionId} deleted successfully.`,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}
