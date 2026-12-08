import { dataService } from '../services/dataService.js';
import { emitToRole, emitToSession } from '../realtime/socket.js';

export async function getSessionPolls(req, res) {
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

    const currentUserId = req.user?.id;
    const polls = await dataService.getSessionPolls(sessionId, currentUserId);

    res.status(200).json({
      success: true,
      sessionId,
      count: polls.length,
      polls,
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
}

export async function createPoll(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can launch classroom polls.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid session ID.' });
      return;
    }

    const { question, options } = req.body || {};

    if (!question || typeof question !== 'string' || question.trim().length < 5 || question.trim().length > 255) {
      res.status(400).json({ success: false, error: 'Poll question must be between 5 and 255 characters.' });
      return;
    }

    if (!Array.isArray(options) || options.length < 2 || options.length > 6) {
      res.status(400).json({ success: false, error: 'Poll must have between 2 and 6 selectable options.' });
      return;
    }

    const cleanedOptions = [
      ...new Set(
        options
          .map((o) => (typeof o === 'string' ? o.trim() : ''))
          .filter((o) => o.length > 0 && o.length <= 255)
      ),
    ];

    if (cleanedOptions.length < 2) {
      res.status(400).json({ success: false, error: 'Please provide at least 2 distinct non-empty options.' });
      return;
    }

    const poll = await dataService.createPoll({
      session_id: sessionId,
      question: question.trim(),
      options: cleanedOptions,
      created_by: req.user.id,
    });

    emitToSession(sessionId, 'poll:created', { sessionId, poll });
    emitToRole('teacher', 'poll:created', { sessionId, pollId: poll.id });

    res.status(201).json({
      success: true,
      message: 'Poll launched successfully.',
      poll,
    });
  } catch (err) {
    res.status(err.status || 400).json({ success: false, error: err.message });
  }
}

export async function respondToPoll(req, res) {
  try {
    if (!req.user || req.user.role !== 'student') {
      res.status(403).json({ success: false, error: 'Only enrolled students can vote in classroom polls.' });
      return;
    }

    const pollId = parseInt(req.params.id, 10);
    if (!Number.isInteger(pollId) || pollId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid poll ID.' });
      return;
    }

    const { response } = req.body || {};
    if (!response || typeof response !== 'string' || !response.trim()) {
      res.status(400).json({ success: false, error: 'A selected option response is required.' });
      return;
    }

    const poll = await dataService.getPollById(pollId);
    if (!poll) {
      res.status(404).json({ success: false, error: 'Poll not found.' });
      return;
    }

    const access = await dataService.canUserAccessSession(req.user, poll.session_id);
    if (!access.allowed) {
      res.status(access.status || 403).json({ success: false, error: access.reason || 'Not enrolled in this course.' });
      return;
    }

    const pollResponse = await dataService.recordPollResponse(pollId, req.user.id, response.trim());

    const sessionId = pollResponse.session_id || poll.session_id;
    if (sessionId) {
      const updatedPolls = await dataService.getSessionPolls(sessionId, null);
      const updatedPoll = updatedPolls.find((p) => p.id === pollId) || null;
      emitToSession(sessionId, 'poll:updated', {
        sessionId,
        pollId,
        action: 'voted',
        poll: updatedPoll,
      });
      emitToRole('teacher', 'poll:updated', { sessionId, pollId, action: 'voted' });
    }

    res.status(201).json({
      success: true,
      message: 'Vote recorded successfully.',
      response: pollResponse,
    });
  } catch (err) {
    const status = err.status || (err.message && err.message.includes('already submitted') ? 409 : 400);
    res.status(status).json({ success: false, error: err.message });
  }
}

export async function updatePollStatus(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can update poll status.' });
      return;
    }

    const pollId = parseInt(req.params.id, 10);
    if (!Number.isInteger(pollId) || pollId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid poll ID.' });
      return;
    }

    const { is_active } = req.body || {};
    if (typeof is_active !== 'boolean') {
      res.status(400).json({ success: false, error: 'Field is_active (boolean) is required.' });
      return;
    }

    const updated = await dataService.setPollStatus(pollId, is_active);
    if (!updated) {
      res.status(404).json({ success: false, error: 'Poll not found.' });
      return;
    }

    emitToSession(updated.session_id, 'poll:updated', {
      sessionId: updated.session_id,
      pollId: updated.id,
      action: is_active ? 'reopened' : 'closed',
      is_active: updated.is_active,
    });
    emitToRole('teacher', 'poll:updated', { sessionId: updated.session_id, pollId: updated.id, action: 'status' });

    res.status(200).json({
      success: true,
      message: is_active ? 'Poll reopened for student voting.' : 'Poll closed. No further votes will be accepted.',
      poll: updated,
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
}

export async function closePoll(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can close polls.' });
      return;
    }

    const pollId = parseInt(req.params.id, 10);
    if (!Number.isInteger(pollId) || pollId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid poll ID.' });
      return;
    }

    const updated = await dataService.setPollStatus(pollId, false);
    if (!updated) {
      res.status(404).json({ success: false, error: 'Poll not found.' });
      return;
    }

    emitToSession(updated.session_id, 'poll:updated', {
      sessionId: updated.session_id,
      pollId: updated.id,
      action: 'closed',
      is_active: false,
    });
    emitToRole('teacher', 'poll:updated', { sessionId: updated.session_id, pollId: updated.id, action: 'closed' });

    res.status(200).json({
      success: true,
      message: 'Poll closed. No further votes will be accepted.',
      poll: updated,
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
}

export async function deletePoll(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can delete polls.' });
      return;
    }

    const pollId = parseInt(req.params.id, 10);
    if (!Number.isInteger(pollId) || pollId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid poll ID.' });
      return;
    }

    const removed = await dataService.deletePoll(pollId);
    if (!removed) {
      res.status(404).json({ success: false, error: 'Poll not found.' });
      return;
    }

    emitToSession(removed.session_id, 'poll:deleted', { sessionId: removed.session_id, pollId });
    emitToRole('teacher', 'poll:deleted', { sessionId: removed.session_id, pollId });

    res.status(200).json({
      success: true,
      message: 'Poll deleted successfully.',
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
}
