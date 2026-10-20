/**
 * ClassPulse — Polls & Interactive Engagement (Vanilla JS)
 * Course: GSS302 Web Development Fundamentals (DOM & Calculations)
 */

document.addEventListener('DOMContentLoaded', async () => {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  const isTeacher = user.role === 'teacher';
  const sessionSelect = document.getElementById('poll-session-select');
  const pollsContainer = document.getElementById('polls-container');
  const teacherActions = document.getElementById('teacher-poll-actions');

  if (teacherActions) {
    teacherActions.style.display = isTeacher ? 'block' : 'none';
  }

  const overviewLink = document.getElementById('overview-link');
  if (overviewLink) {
    overviewLink.href = isTeacher ? '/teacher-dashboard.html' : '/student-dashboard.html';
  }

  // Load Sessions
  const sessRes = await apiFetch('/sessions');
  const sessions = sessRes.sessions || [];

  if (sessionSelect) {
    sessionSelect.innerHTML = '';
    sessions.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `[${s.course_code}] ${s.title}`;
      sessionSelect.appendChild(opt);
    });

    const urlParams = new URLSearchParams(window.location.search);
    const paramSessId = urlParams.get('session');
    if (paramSessId) {
      sessionSelect.value = paramSessId;
    }

    sessionSelect.addEventListener('change', () => {
      loadPolls(sessionSelect.value);
    });
  }

  if (sessions.length > 0) {
    const initialId = sessionSelect ? sessionSelect.value : sessions[0].id;
    loadPolls(initialId);
  }

  // Teacher Create Poll Modal
  const createPollBtn = document.getElementById('open-create-poll-btn');
  const modal = document.getElementById('create-poll-modal');
  const closeBtn = document.getElementById('close-create-poll-modal');
  const pollForm = document.getElementById('create-poll-form');

  if (createPollBtn && modal) {
    createPollBtn.addEventListener('click', () => modal.classList.add('open'));
  }

  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => modal.classList.remove('open'));
  }

  if (pollForm) {
    pollForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const question = document.getElementById('poll-question').value.trim();
      const opt1 = document.getElementById('poll-opt-1').value.trim();
      const opt2 = document.getElementById('poll-opt-2').value.trim();
      const opt3 = document.getElementById('poll-opt-3').value.trim();
      const opt4 = document.getElementById('poll-opt-4').value.trim();

      const options = [opt1, opt2, opt3, opt4].filter((o) => o.length > 0);

      if (options.length < 2) {
        showToast('At least 2 choices are required.', 'error');
        return;
      }

      const sessionId = sessionSelect ? sessionSelect.value : sessions[0].id;

      const res = await apiFetch(`/polls/session/${sessionId}`, {
        method: 'POST',
        body: JSON.stringify({ question, options }),
      });

      if (res.success) {
        showToast('Poll published to students!', 'success');
        modal.classList.remove('open');
        pollForm.reset();
        loadPolls(sessionId);
      } else {
        showToast(res.error || 'Failed to create poll', 'error');
      }
    });
  }
});

async function loadPolls(sessionId) {
  const container = document.getElementById('polls-container');
  if (!container) return;

  const user = getCurrentUser();
  const isTeacher = user && user.role === 'teacher';

  container.innerHTML = '<p class="text-dim text-center py-4">Loading classroom polls...</p>';

  const res = await apiFetch(`/polls/session/${sessionId}`);
  if (!res.success) {
    container.innerHTML = `<p style="color:#fb7185;text-align:center;">${res.error || 'Failed to load polls'}</p>`;
    return;
  }

  const polls = res.polls || [];
  container.innerHTML = '';

  if (polls.length === 0) {
    container.innerHTML = `
      <div class="card text-center" style="padding:3rem 1rem;">
        <h4 style="color:white;margin-bottom:0.5rem;">No active polls in this session</h4>
        <p class="text-dim">${isTeacher ? 'Click "Create New Poll" to launch an interactive question.' : 'The instructor has not posted a poll for this lecture yet.'}</p>
      </div>
    `;
    return;
  }

  polls.forEach((poll) => {
    const card = document.createElement('div');
    card.className = 'card';

    const statusBadge = poll.is_active
      ? '<span class="badge badge-present">Active</span>'
      : '<span class="badge" style="background:#334155;color:#94a3b8;">Closed</span>';

    let optionsHtml = '';
    poll.breakdown.forEach((item) => {
      const isUserChoice = poll.user_choice === item.option;
      const canVote = !isTeacher && poll.is_active && !poll.has_voted;

      optionsHtml += `
        <div class="poll-option-item ${isUserChoice ? 'user-voted' : ''}">
          <div class="poll-option-fill" style="width: ${item.percentage}%;"></div>
          <div class="poll-option-content">
            <div style="display:flex;align-items:center;gap:0.75rem;">
              ${canVote ? `<button class="btn btn-primary btn-sm vote-btn" data-poll-id="${poll.id}" data-option="${escapeHtml(item.option)}">Vote</button>` : ''}
              <span style="font-weight:${isUserChoice ? '700' : '500'};color:${isUserChoice ? 'var(--primary-light)' : 'white'};">
                ${escapeHtml(item.option)} ${isUserChoice ? '✓ (Your Vote)' : ''}
              </span>
            </div>
            <span style="font-family:var(--font-mono);color:var(--text-muted);font-weight:600;">
              ${item.votes} (${item.percentage}%)
            </span>
          </div>
        </div>
      `;
    });

    const closeBtnHtml = isTeacher && poll.is_active
      ? `<button class="btn btn-outline btn-sm close-poll-btn" data-poll-id="${poll.id}">End Poll</button>`
      : '';

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem;">
        <div style="display:flex;align-items:center;gap:0.5rem;">
          ${statusBadge}
          <span style="font-size:0.75rem;color:var(--text-dim);">${poll.total_votes} total response${poll.total_votes !== 1 ? 's' : ''}</span>
        </div>
        ${closeBtnHtml}
      </div>
      <h3 style="font-size:1.05rem;color:white;margin-bottom:1.25rem;">${escapeHtml(poll.question)}</h3>
      <div class="poll-options-list">
        ${optionsHtml}
      </div>
    `;

    // Attach vote listeners
    card.querySelectorAll('.vote-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pollId = btn.getAttribute('data-poll-id');
        const opt = btn.getAttribute('data-option');
        const voteRes = await apiFetch(`/polls/${pollId}/respond`, {
          method: 'POST',
          body: JSON.stringify({ response: opt }),
        });
        if (voteRes.success) {
          showToast('Vote recorded successfully!', 'success');
          loadPolls(sessionId);
        } else {
          showToast(voteRes.error || 'Vote submission failed', 'error');
        }
      });
    });

    // Attach close listener
    const closeBtn = card.querySelector('.close-poll-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', async () => {
        const pollId = closeBtn.getAttribute('data-poll-id');
        await apiFetch(`/polls/${pollId}/close`, { method: 'PATCH' });
        showToast('Poll closed.', 'info');
        loadPolls(sessionId);
      });
    }

    container.appendChild(card);
  });
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
