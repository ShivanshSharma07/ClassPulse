import { classpulseStore } from '../store/classpulseStore.js';

export async function getSessionDoubts(req, res) {
  try {
    const sessionId = parseInt(req.params.id, 10);
    if (isNaN(sessionId)) {
      res.status(400).json({ success: false, error: 'Invalid session ID.' });
      return;
    }

    const doubts = classpulseStore.getSessionDoubts(sessionId);

    res.status(200).json({
      success: true,
      sessionId,
      count: doubts.length,
      doubts,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function createDoubt(req, res) {
  try {
    if (!req.user || req.user.role !== 'student') {
      res.status(403).json({ success: false, error: 'Only students can submit doubts.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    const { question } = req.body;

    if (!question || typeof question !== 'string' || question.trim().length < 5) {
      res.status(400).json({ success: false, error: 'Please enter a clear question (min 5 characters).' });
      return;
    }

    const doubt = classpulseStore.createDoubt(sessionId, req.user.id, question.trim());

    res.status(201).json({
      success: true,
      message: 'Question submitted to the faculty.',
      doubt: {
        ...doubt,
        student_name: req.user.name,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function resolveDoubt(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can resolve doubts.' });
      return;
    }

    const doubtId = parseInt(req.params.id, 10);
    const { answer } = req.body;

    const updated = classpulseStore.resolveDoubt(doubtId, answer ? String(answer).trim() : undefined);

    res.status(200).json({
      success: true,
      message: 'Doubt marked as resolved.',
      doubt: updated,
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}
