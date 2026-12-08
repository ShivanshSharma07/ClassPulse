/**
 * ClassPulse — Classroom Quizzes & Assessments Controller (Vanilla ES6+)
 * Supports Faculty Quiz Creation, Publish/Close, Delete, Live Scoreboard,
 * and Student Timed Attempts with Server-Side Grading & Instant Feedback.
 */

let currentSessionId = null;
let cachedQuizzes = [];
let realtimeClient = null;
let activeTimers = new Map();
let activeAttemptQuizId = null;

document.addEventListener('DOMContentLoaded', async () => {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  const isTeacher = user.role === 'teacher';
  const teacherActions = document.getElementById('teacher-quiz-actions');
  if (teacherActions && isTeacher) {
    teacherActions.style.display = 'block';
  }

  const sessionsRes = await apiFetch('/sessions');
  const sessions = sessionsRes.sessions || [];
  const selectEl = document.getElementById('quiz-session-select');

  if (selectEl) {
    selectEl.innerHTML = '';
    if (sessions.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No lecture sessions available';
      selectEl.appendChild(opt);
      document.getElementById('quizzes-container').innerHTML =
        '<div class="card empty-state"><h4>No enrolled lecture sessions</h4><p>Enroll in a course or schedule a lecture to access quizzes.</p></div>';
      return;
    }

    sessions.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = String(s.id);
      const tag = s.status === 'active' ? 'LIVE · ' : '';
      opt.textContent = `${tag}[${s.course_code}] ${s.title}`;
      selectEl.appendChild(opt);
    });

    const params = new URLSearchParams(window.location.search);
    const paramSession = params.get('session');
    if (paramSession && sessions.some((s) => String(s.id) === paramSession)) {
      selectEl.value = paramSession;
    } else {
      const activeSess = sessions.find((s) => s.status === 'active');
      if (activeSess) selectEl.value = String(activeSess.id);
    }

    currentSessionId = parseInt(selectEl.value, 10);

    selectEl.addEventListener('change', async () => {
      clearAllQuizTimers();
      activeAttemptQuizId = null;
      currentSessionId = parseInt(selectEl.value, 10);
      if (realtimeClient) realtimeClient.joinSession(currentSessionId);
      await loadSessionQuizzes(currentSessionId);
    });
  }

  if (currentSessionId) {
    await loadSessionQuizzes(currentSessionId);
  }

  // Real-Time Socket.IO Room Subscription
  realtimeClient = connectRealtime(currentSessionId, {
    'quiz:created': async (payload) => {
      if (!payload || !currentSessionId || Number(payload.sessionId) === Number(currentSessionId)) {
        showToast('A new classroom quiz was published!', 'info');
        await loadSessionQuizzes(currentSessionId);
      }
    },
    'quiz:updated': async (payload) => {
      if (!payload || !currentSessionId || Number(payload.sessionId) === Number(currentSessionId)) {
        await loadSessionQuizzes(currentSessionId);
      }
    },
    'quiz:submitted': async (payload) => {
      if (isTeacher && (!payload || Number(payload.sessionId) === Number(currentSessionId))) {
        showToast(
          `${payload.studentName || 'A student'} submitted quiz (${payload.score}/${payload.total_points})`,
          'success'
        );
        await loadSessionQuizzes(currentSessionId);
      }
    },
    'quiz:deleted': async (payload) => {
      if (!payload || !currentSessionId || Number(payload.sessionId) === Number(currentSessionId)) {
        await loadSessionQuizzes(currentSessionId);
      }
    },
  });

  if (isTeacher) {
    setupCreateQuizModal();
    setupQuizResultsModal();
  }
});

function clearAllQuizTimers() {
  activeTimers.forEach((intervalId) => clearInterval(intervalId));
  activeTimers.clear();
}

async function loadSessionQuizzes(sessionId) {
  const container = document.getElementById('quizzes-container');
  if (!container || !sessionId) return;

  const res = await apiFetch(`/quizzes/session/${sessionId}`);
  if (!res.success) {
    container.innerHTML = `<div class="card empty-state"><h4>Unable to load quizzes</h4><p>${escapeHtml(res.error || 'Access denied or session unavailable.')}</p></div>`;
    return;
  }

  cachedQuizzes = res.quizzes || [];
  renderQuizzesList(cachedQuizzes);
}

function renderQuizzesList(quizzes) {
  const container = document.getElementById('quizzes-container');
  const user = getCurrentUser();
  const isTeacher = user && user.role === 'teacher';
  if (!container) return;

  if (activeAttemptQuizId && !isTeacher) {
    const stillActive = quizzes.find((q) => q.id === activeAttemptQuizId && q.is_active && !q.submission);
    if (stillActive) return; // Don't wipe in-progress student answers on background refresh
    activeAttemptQuizId = null;
  }

  clearAllQuizTimers();
  container.innerHTML = '';

  if (!Array.isArray(quizzes) || quizzes.length === 0) {
    container.innerHTML = `
      <div class="card empty-state">
        <h4>No quizzes created for this session yet</h4>
        <p>${
          isTeacher
            ? 'Click "+ Create New Quiz" above to publish a timed concept check for your students.'
            : 'When your faculty publishes a quiz for this lecture, it will appear here in real time.'
        }</p>
      </div>
    `;
    return;
  }

  quizzes.forEach((quiz) => {
    const card = document.createElement('div');
    card.className = 'card';

    const statusBadge = quiz.is_active
      ? '<span class="badge badge-present">Open for Attempts</span>'
      : '<span class="badge badge-neutral">Closed</span>';

    if (isTeacher) {
      const questionsPreviewHtml = (quiz.questions || [])
        .map((q, idx) => {
          const optsHtml = (q.options || [])
            .map((opt, oIdx) => {
              const isCorrect = Number(q.correct_option) === oIdx;
              return `<div style="font-size:0.8rem;padding:0.3rem 0.6rem;border-radius:6px;margin-top:0.3rem;${
                isCorrect
                  ? 'background:rgba(16,185,129,0.14);border:1px solid rgba(16,185,129,0.35);color:#6ee7b7;font-weight:600;'
                  : 'background:rgba(15,23,42,0.5);border:1px solid var(--border-subtle);color:var(--text-muted);'
              }">${String.fromCharCode(65 + oIdx)}. ${escapeHtml(opt)} ${isCorrect ? '✓ Correct' : ''}</div>`;
            })
            .join('');
          return `
            <div style="padding:0.85rem;background:rgba(2,6,23,0.45);border:1px solid var(--border-subtle);border-radius:10px;margin-top:0.65rem;">
              <div style="display:flex;justify-content:space-between;gap:0.5rem;margin-bottom:0.35rem;">
                <strong style="color:white;font-size:0.88rem;">Q${idx + 1}. ${escapeHtml(q.question)}</strong>
                <span class="badge badge-active" style="font-size:0.68rem;">${q.points} pts</span>
              </div>
              ${optsHtml}
            </div>
          `;
        })
        .join('');

      card.innerHTML = `
        <div class="card-header" style="margin-bottom:0.85rem;">
          <div>
            <div style="display:flex;align-items:center;gap:0.6rem;flex-wrap:wrap;margin-bottom:0.25rem;">
              ${statusBadge}
              <span class="badge badge-active">${quiz.question_count} Question${quiz.question_count === 1 ? '' : 's'} · ${quiz.total_points} pts</span>
              <span class="badge badge-neutral">${quiz.time_limit_minutes} min</span>
            </div>
            <h3 style="color:white;font-size:1.08rem;">${escapeHtml(quiz.title)}</h3>
            ${quiz.description ? `<p style="font-size:0.82rem;color:var(--text-muted);margin-top:0.2rem;">${escapeHtml(quiz.description)}</p>` : ''}
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-xs" data-view-results="${quiz.id}">Results (${quiz.attempts_count || 0})</button>
            <button type="button" class="btn ${quiz.is_active ? 'btn-secondary' : 'btn-emerald'} btn-xs" data-toggle-quiz="${quiz.id}" data-next-active="${!quiz.is_active}">${
              quiz.is_active ? 'Close Quiz' : 'Reopen Quiz'
            }</button>
            <button type="button" class="btn btn-danger btn-xs" data-delete-quiz="${quiz.id}">Delete</button>
          </div>
        </div>
        <div style="display:flex;gap:1.5rem;flex-wrap:wrap;font-size:0.8rem;color:var(--text-muted);margin-bottom:0.75rem;" class="tabular-nums">
          <span>Submissions: <strong style="color:white;">${quiz.attempts_count || 0}</strong></span>
          <span>Average Score: <strong style="color:#34d399;">${quiz.average_score_percent || 0}%</strong></span>
          <span>Created: ${escapeHtml(formatDateTime(quiz.created_at))}</span>
        </div>
        <details>
          <summary style="cursor:pointer;font-size:0.82rem;color:var(--primary-light);font-weight:600;">Inspect Questions &amp; Answer Key</summary>
          ${questionsPreviewHtml}
        </details>
      `;

      card.querySelector('[data-view-results]')?.addEventListener('click', () => openQuizResults(quiz.id));
      card.querySelector('[data-toggle-quiz]')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const nextActive = btn.getAttribute('data-next-active') === 'true';
        btn.disabled = true;
        const res = await apiFetch(`/quizzes/${quiz.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ is_active: nextActive }),
        });
        btn.disabled = false;
        if (res.success) {
          showToast(res.message || 'Quiz status updated.', 'success');
          await loadSessionQuizzes(currentSessionId);
        } else {
          showToast(res.error || 'Failed to update quiz status', 'error');
        }
      });

      const delBtn = card.querySelector('[data-delete-quiz]');
      if (delBtn) {
        delBtn.addEventListener('click', async () => {
          if (delBtn.getAttribute('data-armed') !== 'true') {
            delBtn.setAttribute('data-armed', 'true');
            delBtn.textContent = 'Confirm Delete';
            setTimeout(() => {
              if (delBtn.isConnected) {
                delBtn.removeAttribute('data-armed');
                delBtn.textContent = 'Delete';
              }
            }, 4000);
            return;
          }
          delBtn.disabled = true;
          const res = await apiFetch(`/quizzes/${quiz.id}`, { method: 'DELETE' });
          if (res.success) {
            showToast('Quiz deleted.', 'info');
            await loadSessionQuizzes(currentSessionId);
          } else {
            delBtn.disabled = false;
            showToast(res.error || 'Failed to delete quiz', 'error');
          }
        });
      }
    } else {
      // Student View
      if (quiz.submission) {
        const sub = quiz.submission;
        const reviewHtml = (quiz.questions || [])
          .map((q, idx) => {
            const chosen = sub.answers && sub.answers[q.id] !== undefined ? Number(sub.answers[q.id]) : null;
            const correct = q.correct_option !== undefined ? Number(q.correct_option) : null;
            const isCorrect = chosen !== null && correct !== null && chosen === correct;
            return `
              <div style="padding:0.75rem;background:rgba(2,6,23,0.45);border:1px solid ${
                isCorrect ? 'rgba(16,185,129,0.35)' : 'rgba(244,63,94,0.35)'
              };border-radius:10px;margin-top:0.6rem;">
                <div style="display:flex;justify-content:space-between;gap:0.5rem;margin-bottom:0.35rem;">
                  <strong style="color:white;font-size:0.86rem;">Q${idx + 1}. ${escapeHtml(q.question)}</strong>
                  <span class="badge ${isCorrect ? 'badge-present' : 'badge-absent'}" style="font-size:0.68rem;">${
                    isCorrect ? `+${q.points} pts` : '0 pts'
                  }</span>
                </div>
                <p style="font-size:0.8rem;color:var(--text-muted);">Your Answer: <strong style="color:white;">${
                  chosen !== null && q.options[chosen] ? escapeHtml(q.options[chosen]) : 'Not answered'
                }</strong></p>
                ${
                  correct !== null && q.options[correct]
                    ? `<p style="font-size:0.8rem;color:#34d399;margin-top:0.15rem;">Correct Answer: <strong>${escapeHtml(q.options[correct])}</strong></p>`
                    : ''
                }
              </div>
            `;
          })
          .join('');

        card.innerHTML = `
          <div class="card-header" style="margin-bottom:0.75rem;">
            <div>
              <div style="display:flex;align-items:center;gap:0.55rem;flex-wrap:wrap;margin-bottom:0.25rem;">
                <span class="badge badge-present">Completed</span>
                <span class="badge badge-active">Score: ${sub.score} / ${sub.total_points} (${sub.percentage}%)</span>
              </div>
              <h3 style="color:white;font-size:1.08rem;">${escapeHtml(quiz.title)}</h3>
              <p style="font-size:0.78rem;color:var(--text-dim);margin-top:0.15rem;">Submitted ${escapeHtml(formatDateTime(sub.submitted_at))}</p>
            </div>
          </div>
          <div class="attendance-progress-bar" style="margin-top:0;margin-bottom:0.85rem;">
            <div class="attendance-progress-fill ${sub.percentage >= 70 ? 'emerald' : 'amber'}" style="width:${sub.percentage}%;"></div>
          </div>
          <details open>
            <summary style="cursor:pointer;font-size:0.82rem;color:var(--primary-light);font-weight:600;">Review Graded Answers</summary>
            ${reviewHtml}
          </details>
        `;
      } else if (!quiz.is_active) {
        card.innerHTML = `
          <div class="card-header" style="margin-bottom:0;">
            <div>
              <div style="display:flex;align-items:center;gap:0.55rem;margin-bottom:0.25rem;">
                ${statusBadge}
                <span class="badge badge-neutral">${quiz.question_count} Questions · ${quiz.total_points} pts</span>
              </div>
              <h3 style="color:white;font-size:1.05rem;">${escapeHtml(quiz.title)}</h3>
              <p style="font-size:0.8rem;color:var(--text-dim);margin-top:0.2rem;">This quiz has been closed by faculty and is no longer accepting submissions.</p>
            </div>
          </div>
        `;
      } else {
        // Active, unattempted quiz
        card.innerHTML = `
          <div class="card-header" style="margin-bottom:0.75rem;">
            <div>
              <div style="display:flex;align-items:center;gap:0.55rem;flex-wrap:wrap;margin-bottom:0.25rem;">
                ${statusBadge}
                <span class="badge badge-active">${quiz.question_count} Questions · ${quiz.total_points} pts</span>
                <span class="badge badge-late" id="quiz-timer-${quiz.id}">Time Limit: ${quiz.time_limit_minutes} min</span>
              </div>
              <h3 style="color:white;font-size:1.08rem;">${escapeHtml(quiz.title)}</h3>
              ${quiz.description ? `<p style="font-size:0.82rem;color:var(--text-muted);margin-top:0.2rem;">${escapeHtml(quiz.description)}</p>` : ''}
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-start-quiz="${quiz.id}">Start Quiz</button>
          </div>
          <div id="quiz-attempt-area-${quiz.id}" style="display:none;margin-top:1rem;"></div>
        `;

        const startBtn = card.querySelector(`[data-start-quiz="${quiz.id}"]`);
        startBtn?.addEventListener('click', () => {
          startStudentQuizAttempt(quiz, card);
        });
      }
    }

    container.appendChild(card);
  });
}

function startStudentQuizAttempt(quiz, card) {
  const area = card.querySelector(`#quiz-attempt-area-${quiz.id}`);
  const startBtn = card.querySelector(`[data-start-quiz="${quiz.id}"]`);
  const timerBadge = card.querySelector(`#quiz-timer-${quiz.id}`);
  if (!area) return;

  activeAttemptQuizId = quiz.id;
  if (startBtn) startBtn.style.display = 'none';
  area.style.display = 'block';

  const questionsHtml = (quiz.questions || [])
    .map((q, idx) => {
      const optionsHtml = (q.options || [])
        .map(
          (opt, oIdx) => `
          <label style="display:flex;align-items:center;gap:0.65rem;padding:0.65rem 0.85rem;border-radius:8px;border:1px solid var(--border-subtle);background:rgba(15,23,42,0.55);cursor:pointer;margin-top:0.45rem;font-size:0.86rem;color:var(--text-secondary);">
            <input type="radio" name="quiz_${quiz.id}_q_${q.id}" value="${oIdx}" required>
            <span><strong>${String.fromCharCode(65 + oIdx)}.</strong> ${escapeHtml(opt)}</span>
          </label>
        `
        )
        .join('');

      return `
        <div style="padding:1rem;background:rgba(2,6,23,0.5);border:1px solid var(--border-subtle);border-radius:10px;margin-bottom:0.85rem;">
          <div style="display:flex;justify-content:space-between;gap:0.5rem;margin-bottom:0.4rem;">
            <strong style="color:white;font-size:0.92rem;">Q${idx + 1}. ${escapeHtml(q.question)}</strong>
            <span class="badge badge-active" style="font-size:0.68rem;">${q.points} pts</span>
          </div>
          ${optionsHtml}
        </div>
      `;
    })
    .join('');

  area.innerHTML = `
    <form id="quiz-submit-form-${quiz.id}">
      ${questionsHtml}
      <div style="display:flex;justify-content:flex-end;gap:0.75rem;margin-top:1rem;">
        <button type="submit" class="btn btn-emerald">Submit Quiz Answers</button>
      </div>
    </form>
  `;

  let remainingSec = Math.max(60, Number(quiz.time_limit_minutes || 10) * 60);
  const updateTimerText = () => {
    const mins = Math.floor(remainingSec / 60);
    const secs = remainingSec % 60;
    if (timerBadge) {
      timerBadge.textContent = `Time Remaining: ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      timerBadge.className = remainingSec <= 60 ? 'badge badge-absent' : 'badge badge-late';
    }
  };
  updateTimerText();

  const submitQuizAnswers = async (autoSubmit = false) => {
    const form = area.querySelector(`#quiz-submit-form-${quiz.id}`);
    if (!form) return;
    const submitBtn = form.querySelector('button[type="submit"]');
    const answers = {};
    (quiz.questions || []).forEach((q) => {
      const checked = form.querySelector(`input[name="quiz_${quiz.id}_q_${q.id}"]:checked`);
      if (checked) answers[q.id] = Number(checked.value);
    });

    if (!autoSubmit && Object.keys(answers).length < (quiz.questions || []).length) {
      showToast('Please select an answer for every question before submitting.', 'error');
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Grading...';
    }
    const timerId = activeTimers.get(quiz.id);
    if (timerId) {
      clearInterval(timerId);
      activeTimers.delete(quiz.id);
    }

    const res = await apiFetch(`/quizzes/${quiz.id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    });

    activeAttemptQuizId = null;

    if (res.success) {
      showToast(res.message || 'Quiz submitted and graded!', 'success');
      await loadSessionQuizzes(currentSessionId);
    } else {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Quiz Answers';
      }
      showToast(res.error || 'Quiz submission failed', 'error');
    }
  };

  const intervalId = setInterval(() => {
    remainingSec -= 1;
    updateTimerText();
    if (remainingSec <= 0) {
      clearInterval(intervalId);
      activeTimers.delete(quiz.id);
      showToast('Time expired — submitting your selected answers.', 'info');
      submitQuizAnswers(true);
    }
  }, 1000);
  activeTimers.set(quiz.id, intervalId);

  const form = area.querySelector(`#quiz-submit-form-${quiz.id}`);
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    submitQuizAnswers(false);
  });
}

// --- TEACHER: CREATE QUIZ MODAL ---
function setupCreateQuizModal() {
  const openBtn = document.getElementById('open-create-quiz-btn');
  const modal = document.getElementById('create-quiz-modal');
  const closeBtn = document.getElementById('close-create-quiz-modal');
  const cancelBtn = document.getElementById('cancel-create-quiz-modal');
  const addQBtn = document.getElementById('add-quiz-question-btn');
  const builder = document.getElementById('quiz-questions-builder');
  const form = document.getElementById('create-quiz-form');

  if (!modal || !builder || !form) return;

  const createQuestionBlock = (index) => {
    const block = document.createElement('div');
    block.className = 'quiz-q-block';
    block.style.cssText =
      'padding:1rem;background:rgba(2,6,23,0.45);border:1px solid var(--border-subtle);border-radius:10px;';
    block.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.65rem;">
        <span style="font-size:0.82rem;font-weight:700;color:var(--primary-light);">Question #${index + 1}</span>
        <div style="display:flex;align-items:center;gap:0.5rem;">
          <label style="font-size:0.75rem;color:var(--text-muted);">Points:</label>
          <input type="number" class="form-input quiz-q-points" value="10" min="1" max="100" style="width:72px;padding:0.25rem 0.45rem;font-size:0.78rem;">
          ${index > 0 ? '<button type="button" class="btn btn-danger btn-xs remove-q-btn">Remove</button>' : ''}
        </div>
      </div>
      <div class="form-group" style="margin-bottom:0.6rem;">
        <input type="text" class="form-input quiz-q-text" placeholder="Enter question prompt..." required>
      </div>
      <div class="form-row-2" style="gap:0.5rem;">
        <input type="text" class="form-input quiz-q-opt" placeholder="Option A (Required)" required>
        <input type="text" class="form-input quiz-q-opt" placeholder="Option B (Required)" required>
        <input type="text" class="form-input quiz-q-opt" placeholder="Option C (Optional)">
        <input type="text" class="form-input quiz-q-opt" placeholder="Option D (Optional)">
      </div>
      <div style="display:flex;align-items:center;gap:0.6rem;margin-top:0.65rem;">
        <label style="font-size:0.78rem;color:var(--text-muted);white-space:nowrap;">Correct Answer:</label>
        <select class="form-select quiz-q-correct" style="max-width:180px;padding:0.35rem 0.65rem;font-size:0.8rem;">
          <option value="0">Option A</option>
          <option value="1">Option B</option>
          <option value="2">Option C</option>
          <option value="3">Option D</option>
        </select>
      </div>
    `;

    block.querySelector('.remove-q-btn')?.addEventListener('click', () => {
      block.remove();
    });
    return block;
  };

  const resetBuilder = () => {
    builder.innerHTML = '';
    builder.appendChild(createQuestionBlock(0));
  };

  const closeModal = () => modal.classList.remove('open');

  openBtn?.addEventListener('click', () => {
    if (!currentSessionId) {
      showToast('Select a lecture session first.', 'error');
      return;
    }
    resetBuilder();
    modal.classList.add('open');
  });

  closeBtn?.addEventListener('click', closeModal);
  cancelBtn?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
  });

  addQBtn?.addEventListener('click', () => {
    const count = builder.querySelectorAll('.quiz-q-block').length;
    if (count >= 20) {
      showToast('Maximum 20 questions per quiz in quick builder.', 'info');
      return;
    }
    builder.appendChild(createQuestionBlock(count));
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('quiz-title-input').value.trim();
    const description = document.getElementById('quiz-desc-input').value.trim();
    const timeLimit = parseInt(document.getElementById('quiz-limit-input').value, 10) || 10;

    const blocks = Array.from(builder.querySelectorAll('.quiz-q-block'));
    const questions = [];
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const qText = b.querySelector('.quiz-q-text').value.trim();
      const rawOpts = Array.from(b.querySelectorAll('.quiz-q-opt')).map((inp) => inp.value.trim());
      const cleanOpts = rawOpts.filter(Boolean);
      const correctIdx = parseInt(b.querySelector('.quiz-q-correct').value, 10);
      const points = parseInt(b.querySelector('.quiz-q-points').value, 10) || 10;

      if (qText.length < 3 || cleanOpts.length < 2) {
        showToast(`Question #${i + 1} needs prompt text and at least 2 options.`, 'error');
        return;
      }
      if (correctIdx >= cleanOpts.length) {
        showToast(`Question #${i + 1}: select a correct answer among the filled options.`, 'error');
        return;
      }
      questions.push({
        question: qText,
        options: cleanOpts,
        correct_option: correctIdx,
        points,
      });
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const origText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Publishing...';

    const res = await apiFetch(`/quizzes/session/${currentSessionId}`, {
      method: 'POST',
      body: JSON.stringify({
        title,
        description,
        time_limit_minutes: timeLimit,
        questions,
      }),
    });

    submitBtn.disabled = false;
    submitBtn.textContent = origText;

    if (res.success) {
      showToast('Quiz published to students!', 'success');
      closeModal();
      form.reset();
      await loadSessionQuizzes(currentSessionId);
    } else {
      showToast(res.error || 'Failed to publish quiz', 'error');
    }
  });
}

// --- TEACHER: RESULTS SCOREBOARD MODAL ---
function setupQuizResultsModal() {
  const modal = document.getElementById('quiz-results-modal');
  const closeBtn = document.getElementById('close-quiz-results-modal');
  if (!modal) return;
  const closeModal = () => modal.classList.remove('open');
  closeBtn?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
  });
}

async function openQuizResults(quizId) {
  const modal = document.getElementById('quiz-results-modal');
  const titleEl = document.getElementById('quiz-results-title');
  const summaryEl = document.getElementById('quiz-results-summary');
  const tbody = document.getElementById('quiz-results-tbody');
  if (!modal || !tbody) return;

  tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:1.25rem;color:var(--text-muted);">Loading quiz submissions...</td></tr>';
  modal.classList.add('open');

  const res = await apiFetch(`/quizzes/${quizId}/results`);
  if (!res.success) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:1.25rem;color:#fb7185;">${escapeHtml(res.error || 'Unable to load results')}</td></tr>`;
    return;
  }

  if (titleEl) titleEl.textContent = `${res.quiz?.title || 'Quiz'} — Scoreboard`;
  if (summaryEl) {
    summaryEl.textContent = `${res.attemptsCount || 0} submission${res.attemptsCount === 1 ? '' : 's'} · Average: ${res.averageScorePercent || 0}% · Total Possible: ${res.quiz?.total_points || 0} pts`;
  }

  const rows = Array.isArray(res.results) ? res.results : [];
  tbody.innerHTML = '';
  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:1.25rem;color:var(--text-muted);">No students have submitted this quiz yet.</td></tr>';
    return;
  }

  rows.forEach((r) => {
    const tr = document.createElement('tr');
    const badgeClass = r.percentage >= 75 ? 'badge-present' : r.percentage >= 50 ? 'badge-late' : 'badge-absent';
    tr.innerHTML = `
      <td style="font-weight:600;color:white;">${escapeHtml(r.student_name)}</td>
      <td style="font-family:var(--font-mono);font-size:0.78rem;color:var(--primary-light);">${escapeHtml(r.student_roll_no || '—')}</td>
      <td class="tabular-nums" style="color:white;font-weight:700;">${r.score} / ${r.total_points}</td>
      <td><span class="badge ${badgeClass}">${r.percentage}%</span></td>
      <td style="text-align:right;font-size:0.78rem;color:var(--text-dim);">${escapeHtml(formatDateTime(r.submitted_at))}</td>
    `;
    tbody.appendChild(tr);
  });
}
