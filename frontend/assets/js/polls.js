/**
 * ClassPulse — Polls & Interactive Engagement Controller (Vanilla ES6+)
 * Supports 2-6 options, Close/Reopen/Delete polls, duplicate-vote rejection,
 * and live Socket.IO real-time updates without page reload.
 */

let activePollSessionId = null;
let pollSocket = null;

document.addEventListener('DOMContentLoaded', async () => {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  const isTeacher = user.role === 'teacher';
  const sessionSelect = document.getElementById('poll-session-select');
  const teacherActions = document.getElementById('teacher-poll-actions');

  if (teacherActions) {
    teacherActions.style.display = isTeacher ? 'block' : 'none';
  }

  const overviewLink = document.getElementById('overview-link');
  if (overviewLink) {
    overviewLink.href = isTeacher ? '/teacher-dashboard.html' : '/student-dashboard.html';
  }

  const sessRes = await apiFetch('/sessions');
  const sessions = sessRes.sessions || [];

  if (sessionSelect) {
    sessionSelect.innerHTML = '';
    if (sessions.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No lecture sessions available';
      sessionSelect.appendChild(opt);
    } else {
      sessions.forEach((s) => {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = `[${s.course_code}] ${s.title}`;
        sessionSelect.appendChild(opt);
      });

      const urlParams = new URLSearchParams(window.location.search);
      const paramSessId = urlParams.get('session');
      if (paramSessId && sessions.some((s) => String(s.id) === String(paramSessId))) {
        sessionSelect.value = paramSessId;
      }
    }

    sessionSelect.addEventListener('change', () => {
      if (sessionSelect.value) {
        activePollSessionId = sessionSelect.value;
        if (pollSocket) pollSocket.joinSession(activePollSessionId);
        loadPolls(activePollSessionId);
      }
    });
  }

  if (sessions.length > 0) {
    activePollSessionId = sessionSelect ? sessionSelect.value : sessions[0].id;
    await loadPolls(activePollSessionId);
  } else {
    const container = document.getElementById('polls-container');
    if (container) {
      container.innerHTML =
        '<div class="card empty-state"><h4>No sessions available</h4><p>Polls will appear once a classroom session is scheduled.</p></div>';
    }
  }

  // Real-Time Socket.IO Sync for Polls
  const handlePollRealtime = (payload) => {
    if (!activePollSessionId) return;
    if (!payload || !payload.sessionId || String(payload.sessionId) === String(activePollSessionId)) {
      loadPolls(activePollSessionId, true);
    }
  };

  pollSocket = connectRealtime(activePollSessionId, {
    'poll:created': handlePollRealtime,
    'poll:updated': handlePollRealtime,
    'poll:deleted': handlePollRealtime,
  });

  // Teacher Create Poll Modal & Dynamic Options (up to 6)
  const createPollBtn = document.getElementById('open-create-poll-btn');
  const modal = document.getElementById('create-poll-modal');
  const closeBtn = document.getElementById('close-create-poll-modal');
  const cancelBtn = document.getElementById('cancel-create-poll-modal');
  const pollForm = document.getElementById('create-poll-form');
  const addOptionBtn = document.getElementById('add-poll-option-btn');
  const optionsWrapper = document.getElementById('poll-options-inputs');

  const closeModal = () => {
    if (modal) modal.classList.remove('open');
  };

  if (createPollBtn && modal) {
    createPollBtn.addEventListener('click', () => modal.classList.add('open'));
  }

  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
    });
  }

  if (addOptionBtn && optionsWrapper) {
    addOptionBtn.addEventListener('click', () => {
      const existing = optionsWrapper.querySelectorAll('.poll-opt-input').length;
      if (existing >= 6) {
        showToast('Maximum 6 options allowed per poll.', 'info');
        return;
      }
      const nextNum = existing + 1;
      const input = document.createElement('input');
      input.type = 'text';
      input.id = `poll-opt-${nextNum}`;
      input.className = 'form-input poll-opt-input';
      input.placeholder = `Option ${nextNum} (Optional)`;
      input.style.marginBottom = '0.5rem';
      optionsWrapper.appendChild(input);
      input.focus();
    });
  }

  if (pollForm) {
    pollForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const question = document.getElementById('poll-question').value.trim();
      const optionInputs = Array.from(document.querySelectorAll('.poll-opt-input'));
      const options = [...new Set(optionInputs.map((el) => el.value.trim()).filter((o) => o.length > 0))];

      if (question.length < 5) {
        showToast('Poll question must be at least 5 characters.', 'error');
        return;
      }

      if (options.length < 2) {
        showToast('Please provide at least 2 distinct options.', 'error');
        return;
      }

      const sessionId = sessionSelect ? sessionSelect.value : '';
      if (!sessionId) {
        showToast('Please select a session first.', 'error');
        return;
      }

      const submitBtn = pollForm.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Publishing...';

      const res = await apiFetch(`/polls/session/${sessionId}`, {
        method: 'POST',
        body: JSON.stringify({ question, options }),
      });

      submitBtn.disabled = false;
      submitBtn.textContent = originalText;

      if (res.success) {
        showToast('Poll published to students in real time.', 'success');
        closeModal();
        pollForm.reset();
        await loadPolls(sessionId);
      } else {
        showToast(res.error || 'Failed to create poll', 'error');
      }
    });
  }
});

async function loadPolls(sessionId, silent = false) {
  const container = document.getElementById('polls-container');
  if (!container) return;

  const user = getCurrentUser();
  const isTeacher = user && user.role === 'teacher';

  if (!silent) {
    container.innerHTML =
      '<div class="card empty-state"><p>Loading classroom polls...</p></div>';
  }

  const res = await apiFetch(`/polls/session/${sessionId}`);
  if (!res.success) {
    container.innerHTML = `<div class="card empty-state"><p style="color:#fb7185;">${escapeHtml(
      res.error || 'Failed to load polls'
    )}</p></div>`;
    return;
  }

  const polls = res.polls || [];
  container.innerHTML = '';

  if (polls.length === 0) {
    container.innerHTML = `
      <div class="card empty-state">
        <h4>No polls in this session</h4>
        <p>${
          isTeacher
            ? 'Click "Create New Poll" to launch an interactive concept check.'
            : 'The instructor has not posted a poll for this lecture yet.'
        }</p>
      </div>
    `;
    return;
  }

  polls.forEach((poll) => {
    const card = document.createElement('div');
    card.className = 'card';

    const statusBadge = poll.is_active
      ? '<span class="badge badge-present">Active</span>'
      : '<span class="badge badge-neutral">Closed</span>';

    let optionsHtml = '';
    poll.breakdown.forEach((item) => {
      const isUserChoice = poll.user_choice === item.option;
      const canVote = !isTeacher && poll.is_active && !poll.has_voted;

      optionsHtml += `
        <div class="poll-option-item ${isUserChoice ? 'user-voted' : ''}">
          <div class="poll-option-fill" style="width: ${item.percentage}%;"></div>
          <div class="poll-option-content">
            <div style="display:flex;align-items:center;gap:0.75rem;min-width:0;">
              ${
                canVote
                  ? `<button type="button" class="btn btn-primary btn-xs vote-btn" data-poll-id="${poll.id}" data-option="${escapeHtml(
                      item.option
                    )}">Vote</button>`
                  : ''
              }
              <span style="font-weight:${isUserChoice ? '700' : '500'};color:${
        isUserChoice ? '#a5b4fc' : 'white'
      };">
                ${escapeHtml(item.option)}${isUserChoice ? ' (Your Vote)' : ''}
              </span>
            </div>
            <span class="tabular-nums" style="font-family:var(--font-mono);color:var(--text-muted);font-weight:600;white-space:nowrap;">
              ${item.votes} (${item.percentage}%)
            </span>
          </div>
        </div>
      `;
    });

    const teacherControlsHtml = isTeacher
      ? `<div style="display:flex;gap:0.45rem;align-items:center;flex-wrap:wrap;">
          <button type="button" class="btn ${poll.is_active ? 'btn-outline' : 'btn-emerald'} btn-xs toggle-poll-status-btn" data-poll-id="${poll.id}" data-next-active="${!poll.is_active}">
            ${poll.is_active ? 'End Poll' : 'Reopen Poll'}
          </button>
          <button type="button" class="btn btn-danger btn-xs delete-poll-btn" data-poll-id="${poll.id}">Delete</button>
        </div>`
      : '';

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;margin-bottom:0.75rem;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:0.65rem;">
          ${statusBadge}
          <span class="tabular-nums" style="font-size:0.78rem;color:var(--text-muted);">${poll.total_votes} response${
      poll.total_votes !== 1 ? 's' : ''
    }</span>
        </div>
        ${teacherControlsHtml}
      </div>
      <h3 style="font-size:1.05rem;color:white;margin-bottom:1.1rem;">${escapeHtml(poll.question)}</h3>
      <div class="poll-options-list">
        ${optionsHtml}
      </div>
    `;

    card.querySelectorAll('.vote-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pollId = btn.getAttribute('data-poll-id');
        const opt = btn.getAttribute('data-option');
        btn.disabled = true;
        const voteRes = await apiFetch(`/polls/${pollId}/respond`, {
          method: 'POST',
          body: JSON.stringify({ response: opt }),
        });
        btn.disabled = false;
        if (voteRes.success) {
          showToast('Vote recorded successfully.', 'success');
          await loadPolls(sessionId);
        } else {
          showToast(voteRes.error || 'Vote submission failed', 'error');
        }
      });
    });

    const toggleBtn = card.querySelector('.toggle-poll-status-btn');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', async () => {
        const pollId = toggleBtn.getAttribute('data-poll-id');
        const nextActive = toggleBtn.getAttribute('data-next-active') === 'true';
        toggleBtn.disabled = true;
        const statusRes = await apiFetch(`/polls/${pollId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ is_active: nextActive }),
        });
        toggleBtn.disabled = false;
        if (statusRes.success) {
          showToast(statusRes.message || 'Poll updated.', 'info');
          await loadPolls(sessionId);
        } else {
          showToast(statusRes.error || 'Failed to update poll', 'error');
        }
      });
    }

    const delBtn = card.querySelector('.delete-poll-btn');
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
        const pollId = delBtn.getAttribute('data-poll-id');
        delBtn.disabled = true;
        const delRes = await apiFetch(`/polls/${pollId}`, { method: 'DELETE' });
        if (delRes.success) {
          showToast('Poll deleted.', 'info');
          await loadPolls(sessionId);
        } else {
          delBtn.disabled = false;
          showToast(delRes.error || 'Failed to delete poll', 'error');
        }
      });
    }

    container.appendChild(card);
  });
}
