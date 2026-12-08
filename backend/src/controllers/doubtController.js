import { dataService } from '../services/dataService.js';
import { emitToRole, emitToSession } from '../realtime/socket.js';

export async function getSessionDoubts(req, res) {
  try {
    const sessionId = parseInt(req.params.id, 10);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid session ID.' });
      return;
    }

    const access = await dataService.canUserAccessSession(req.user, sessionId);
    if (!access.allowed) {
      res.status(access.status || 403).json({ success: false, error: access.reason || 'Access denied.' });
      return;
    }

    const doubts = await dataService.getSessionDoubts(sessionId);

    res.status(200).json({
      success: true,
      sessionId,
      count: doubts.length,
      doubts,
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
}

export async function createDoubt(req, res) {
  try {
    if (!req.user || req.user.role !== 'student') {
      res.status(403).json({ success: false, error: 'Only students can submit doubts.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid session ID.' });
      return;
    }

    const access = await dataService.canUserAccessSession(req.user, sessionId);
    if (!access.allowed) {
      res.status(access.status || 403).json({ success: false, error: access.reason || 'Not enrolled in this course.' });
      return;
    }

    const { question } = req.body || {};
    if (!question || typeof question !== 'string' || question.trim().length < 5 || question.trim().length > 2000) {
      res.status(400).json({ success: false, error: 'Please enter a clear question (5–2000 characters).' });
      return;
    }

    const doubt = await dataService.createDoubt(sessionId, req.user.id, question.trim());
    const enriched = {
      ...doubt,
      student_name: req.user.name,
    };

    emitToSession(sessionId, 'doubt:created', { sessionId, doubt: enriched });
    emitToRole('teacher', 'doubt:created', { sessionId, doubtId: enriched.id });

    res.status(201).json({
      success: true,
      message: 'Question submitted to the faculty.',
      doubt: enriched,
    });
  } catch (err) {
    res.status(err.status || 400).json({ success: false, error: err.message });
  }
}

export async function resolveDoubt(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can resolve doubts.' });
      return;
    }

    const doubtId = parseInt(req.params.id, 10);
    if (!Number.isInteger(doubtId) || doubtId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid doubt ID.' });
      return;
    }

    const { answer } = req.body || {};
    if (answer !== undefined && (typeof answer !== 'string' || answer.trim().length > 4000)) {
      res.status(400).json({ success: false, error: 'Answer must be a valid string (max 4000 characters).' });
      return;
    }

    const updated = await dataService.resolveDoubt(
      doubtId,
      answer && answer.trim() ? answer.trim() : undefined
    );

    if (updated?.session_id) {
      emitToSession(updated.session_id, 'doubt:resolved', {
        sessionId: updated.session_id,
        doubt: updated,
      });
      emitToRole('teacher', 'doubt:resolved', { sessionId: updated.session_id, doubtId: updated.id });
    }

    res.status(200).json({
      success: true,
      message: 'Doubt marked as resolved.',
      doubt: updated,
    });
  } catch (err) {
    res.status(err.status || 400).json({ success: false, error: err.message });
  }
}
