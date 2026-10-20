import { classpulseStore } from '../store/classpulseStore.js';

export async function getSessionQuizzes(req, res) {
  try {
    const sessionId = parseInt(req.params.id, 10);
    if (isNaN(sessionId)) {
      res.status(400).json({ success: false, error: 'Invalid session ID.' });
      return;
    }

    const currentUserId = req.user?.id;
    const quizzes = classpulseStore.getSessionQuizzes(sessionId, currentUserId);

    res.status(200).json({
      success: true,
      sessionId,
      count: quizzes.length,
      quizzes,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function createQuiz(req, res) {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      res.status(403).json({ success: false, error: 'Only teachers can create quizzes.' });
      return;
    }

    const sessionId = parseInt(req.params.id, 10);
    const { title, description, time_limit_minutes, questions } = req.body;

    if (!title || typeof title !== 'string' || title.trim().length < 3) {
      res.status(400).json({ success: false, error: 'Quiz title is required (min 3 chars).' });
      return;
    }

    if (!Array.isArray(questions) || questions.length === 0) {
      res.status(400).json({ success: false, error: 'A quiz must contain at least one question.' });
      return;
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.question || !Array.isArray(q.options) || q.options.length < 2 || typeof q.correct_option !== 'number') {
        res.status(400).json({
          success: false,
          error: `Question #${i + 1} is invalid. Must provide question text, at least 2 options, and a correct_option index.`,
        });
        return;
      }
    }

    const quiz = classpulseStore.createQuiz({
      session_id: sessionId,
      title: title.trim(),
      description: description ? description.trim() : '',
      time_limit_minutes: time_limit_minutes ? parseInt(time_limit_minutes, 10) : 10,
      created_by: req.user.id,
      questions,
    });

    res.status(201).json({
      success: true,
      message: 'Quiz created successfully.',
      quiz,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

export async function submitQuiz(req, res) {
  try {
    if (!req.user || req.user.role !== 'student') {
      res.status(403).json({ success: false, error: 'Only students can submit quiz answers.' });
      return;
    }

    const quizId = parseInt(req.params.id, 10);
    const { answers } = req.body;

    if (!answers || typeof answers !== 'object') {
      res.status(400).json({ success: false, error: 'Answers object is required.' });
      return;
    }

    const submission = classpulseStore.submitQuizAnswers(quizId, req.user.id, answers);

    res.status(200).json({
      success: true,
      message: `Quiz submitted. Score: ${submission.score}/${submission.total_points}`,
      submission,
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}
