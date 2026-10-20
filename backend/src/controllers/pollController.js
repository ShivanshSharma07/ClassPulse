import { classpulseStore } from '../store/classpulseStore.js';

export async function getSessionPolls(req, res) {
  try {
    const sessionId = parseInt(req.params.id, 10);
    if (isNaN(sessionId)) {
      res.status(400).json({ success: false, error: 'Invalid session ID.' });
      return;
    }

    const currentUserId = req.user?.id;
    const polls = classpulseStore.getSessionPolls(sessionId, currentUserId);

    res.status(200).json({
      success: true,
      sessionId,
      count: polls.length,
      polls,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function createPoll(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can launch classroom polls.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    const { question, options } = req.body;

    if (!question || typeof question !== 'string' || question.trim().length < 5) {
      res.status(400).json({ success: false, error: 'Poll question must be at least 5 characters long.' });
      return;
    }

    if (!Array.isArray(options) || options.length < 2) {
      res.status(400).json({ success: false, error: 'Poll must have at least 2 selectable options.' });
      return;
    }

    const cleanedOptions = options
      .map((o) => (typeof o === 'string' ? o.trim() : ''))
      .filter((o) => o.length > 0);

    if (cleanedOptions.length < 2) {
      res.status(400).json({ success: false, error: 'Please provide at least 2 non-empty options.' });
      return;
    }

    const poll = classpulseStore.createPoll({
      session_id: sessionId,
      question: question.trim(),
      options: cleanedOptions,
      created_by: req.user.id,
    });

    res.status(201).json({
      success: true,
      message: 'Poll launched successfully.',
      poll,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function respondToPoll(req, res) {
  try {
    if (!req.user || req.user.role !== 'student') {
      res.status(403).json({ success: false, error: 'Only enrolled students can vote in classroom polls.' });
      return;
    }

    const pollId = parseInt(req.params.id, 10);
    const { response } = req.body;

    if (!response || typeof response !== 'string') {
      res.status(400).json({ success: false, error: 'A selected option response is required.' });
      return;
    }

    const pollResponse = classpulseStore.recordPollResponse(pollId, req.user.id, response.trim());

    res.status(201).json({
      success: true,
      message: 'Vote recorded successfully.',
      response: pollResponse,
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}

export async function closePoll(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can close polls.' });
      return;
    }

    const pollId = parseInt(req.params.id, 10);
    const success = classpulseStore.closePoll(pollId);

    if (!success) {
      res.status(404).json({ success: false, error: 'Poll not found.' });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Poll closed. No further votes will be accepted.',
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}
