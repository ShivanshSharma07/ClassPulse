import { classpulseStore } from '../store/classpulseStore.js';

export async function listSessions(req, res) {
  try {
    const sessions = classpulseStore.getAllSessions();
    res.status(200).json({ success: true, count: sessions.length, sessions });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function getSession(req, res) {
  try {
    const sessionId = parseInt(req.params.id, 10);
    if (isNaN(sessionId)) {
      res.status(400).json({ success: false, error: 'Invalid session ID parameter.' });
      return;
    }

    const session = classpulseStore.getSessionById(sessionId);
    if (!session) {
      res.status(404).json({ success: false, error: `Session #${sessionId} not found.` });
      return;
    }

    const currentUserId = req.user?.id;
    const polls = classpulseStore.getSessionPolls(sessionId, currentUserId);
    const doubts = classpulseStore.getSessionDoubts(sessionId);
    const quizzes = classpulseStore.getSessionQuizzes(sessionId, currentUserId);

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
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function createSession(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only authorized faculty can create classroom sessions.' });
      return;
    }

    const { title, course_code, scheduled_at } = req.body;

    if (!title || typeof title !== 'string' || title.trim().length < 3) {
      res.status(400).json({ success: false, error: 'Session title is required (min 3 chars).' });
      return;
    }

    if (!course_code || typeof course_code !== 'string') {
      res.status(400).json({ success: false, error: 'Course code is required (e.g., CS402-AI).' });
      return;
    }

    const dateVal = scheduled_at ? new Date(scheduled_at) : new Date();
    if (isNaN(dateVal.getTime())) {
      res.status(400).json({ success: false, error: 'Invalid scheduled_at datetime format.' });
      return;
    }

    const session = classpulseStore.createSession({
      title: title.trim(),
      course_code: course_code.trim(),
      teacher_id: req.user.id,
      scheduled_at: dateVal.toISOString(),
    });

    res.status(201).json({
      success: true,
      message: 'Classroom session created successfully.',
      session,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function updateSessionStatus(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can change session status.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    const { status } = req.body;

    const validStatuses = ['scheduled', 'active', 'completed', 'cancelled'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({
        success: false,
        error: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
      });
      return;
    }

    const updated = classpulseStore.updateSessionStatus(sessionId, status);
    if (!updated) {
      res.status(404).json({ success: false, error: 'Session not found.' });
      return;
    }

    res.status(200).json({
      success: true,
      message: `Session status updated to '${status}'.`,
      session: updated,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}
