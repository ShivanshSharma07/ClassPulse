import { dataService } from '../services/dataService.js';
import { emitToRole, emitToSession } from '../realtime/socket.js';

export async function getSessionQuizzes(req, res) {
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

    const quizzes = await dataService.getSessionQuizzes(sessionId, req.user);

    res.status(200).json({
      success: true,
      sessionId,
      count: quizzes.length,
      quizzes,
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
}

export async function createQuiz(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can create quizzes.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid session ID.' });
      return;
    }

    const { title, description, time_limit_minutes, questions } = req.body || {};

    if (!title || typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 150) {
      res.status(400).json({ success: false, error: 'Quiz title is required (3–150 characters).' });
      return;
    }

    const parsedLimit = time_limit_minutes !== undefined ? parseInt(time_limit_minutes, 10) : 10;
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 180) {
      res.status(400).json({ success: false, error: 'Time limit must be between 1 and 180 minutes.' });
      return;
    }

    if (!Array.isArray(questions) || questions.length === 0 || questions.length > 50) {
      res.status(400).json({ success: false, error: 'A quiz must contain between 1 and 50 questions.' });
      return;
    }

    const normalizedQuestions = [];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q || typeof q.question !== 'string' || q.question.trim().length < 3) {
        res.status(400).json({
          success: false,
          error: `Question #${i + 1} text must be at least 3 characters.`,
        });
        return;
      }
      if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6) {
        res.status(400).json({
          success: false,
          error: `Question #${i + 1} must have between 2 and 6 options.`,
        });
        return;
      }
      const cleanOpts = q.options.map((o) => (typeof o === 'string' ? o.trim() : '')).filter(Boolean);
      if (cleanOpts.length < 2) {
        res.status(400).json({
          success: false,
          error: `Question #${i + 1} must have at least 2 non-empty options.`,
        });
        return;
      }
      const correctIdx = Number(q.correct_option);
      if (!Number.isInteger(correctIdx) || correctIdx < 0 || correctIdx >= cleanOpts.length) {
        res.status(400).json({
          success: false,
          error: `Question #${i + 1} has an invalid correct_option index (must be 0 to ${cleanOpts.length - 1}).`,
        });
        return;
      }
      const pts = q.points !== undefined ? parseInt(q.points, 10) : 10;
      if (!Number.isInteger(pts) || pts < 1 || pts > 100) {
        res.status(400).json({
          success: false,
          error: `Question #${i + 1} points must be between 1 and 100.`,
        });
        return;
      }
      normalizedQuestions.push({
        question: q.question.trim(),
        options: cleanOpts,
        correct_option: correctIdx,
        points: pts,
      });
    }

    const quiz = await dataService.createQuiz({
      session_id: sessionId,
      title: title.trim(),
      description: typeof description === 'string' ? description.trim().slice(0, 255) : '',
      time_limit_minutes: parsedLimit,
      created_by: req.user.id,
      questions: normalizedQuestions,
    });

    emitToSession(sessionId, 'quiz:created', {
      sessionId,
      quizId: quiz.id,
      title: quiz.title,
    });
    emitToRole('teacher', 'quiz:created', { sessionId, quizId: quiz.id });

    res.status(201).json({
      success: true,
      message: 'Quiz published successfully.',
      quiz,
    });
  } catch (err) {
    res.status(err.status || 400).json({ success: false, error: err.message });
  }
}

export async function updateQuizStatus(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can open or close quizzes.' });
      return;
    }

    const quizId = parseInt(req.params.id, 10);
    if (!Number.isInteger(quizId) || quizId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid quiz ID.' });
      return;
    }

    const { is_active } = req.body || {};
    if (typeof is_active !== 'boolean') {
      res.status(400).json({ success: false, error: 'Field is_active (boolean) is required.' });
      return;
    }

    const updated = await dataService.setQuizStatus(quizId, is_active);
    if (!updated) {
      res.status(404).json({ success: false, error: 'Quiz not found.' });
      return;
    }

    emitToSession(updated.session_id, 'quiz:updated', {
      sessionId: updated.session_id,
      quizId: updated.id,
      is_active: updated.is_active,
      action: is_active ? 'opened' : 'closed',
    });
    emitToRole('teacher', 'quiz:updated', { sessionId: updated.session_id, quizId: updated.id });

    res.status(200).json({
      success: true,
      message: is_active ? 'Quiz reopened for student attempts.' : 'Quiz closed. No further submissions will be accepted.',
      quiz: updated,
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
}

export async function getQuizResults(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only faculty can view full quiz scoreboards.' });
      return;
    }

    const quizId = parseInt(req.params.id, 10);
    if (!Number.isInteger(quizId) || quizId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid quiz ID.' });
      return;
    }

    const data = await dataService.getQuizResults(quizId);
    if (!data) {
      res.status(404).json({ success: false, error: 'Quiz not found.' });
      return;
    }

    res.status(200).json({
      success: true,
      ...data,
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
}

export async function deleteQuiz(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can delete quizzes.' });
      return;
    }

    const quizId = parseInt(req.params.id, 10);
    if (!Number.isInteger(quizId) || quizId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid quiz ID.' });
      return;
    }

    const removed = await dataService.deleteQuiz(quizId);
    if (!removed) {
      res.status(404).json({ success: false, error: 'Quiz not found.' });
      return;
    }

    emitToSession(removed.session_id, 'quiz:deleted', { sessionId: removed.session_id, quizId });
    emitToRole('teacher', 'quiz:deleted', { sessionId: removed.session_id, quizId });

    res.status(200).json({
      success: true,
      message: 'Quiz deleted successfully.',
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
}

export async function submitQuiz(req, res) {
  try {
    if (!req.user || req.user.role !== 'student') {
      res.status(403).json({ success: false, error: 'Only students can submit quiz answers.' });
      return;
    }

    const quizId = parseInt(req.params.id, 10);
    if (!Number.isInteger(quizId) || quizId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid quiz ID.' });
      return;
    }

    const { answers } = req.body || {};
    if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
      res.status(400).json({ success: false, error: 'Answers object is required.' });
      return;
    }

    const submission = await dataService.submitQuizAnswers(quizId, req.user.id, answers);

    if (submission.session_id) {
      emitToRole('teacher', 'quiz:submitted', {
        sessionId: submission.session_id,
        quizId,
        studentId: req.user.id,
        studentName: req.user.name,
        score: submission.score,
        total_points: submission.total_points,
        percentage: submission.percentage,
      });
    }

    res.status(201).json({
      success: true,
      message: `Quiz submitted! Score: ${submission.score}/${submission.total_points} (${submission.percentage}%)`,
      submission,
    });
  } catch (err) {
    res.status(err.status || 400).json({ success: false, error: err.message });
  }
}
