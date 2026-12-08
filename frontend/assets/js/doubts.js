/**
 * ClassPulse — Doubts & Discussion Controller (Vanilla ES6+)
 * Safe textContent DOM rendering, search, student "My Questions" filter, and live Socket.IO updates.
 */

let allLoadedDoubts = [];
let activeDoubtFilter = 'all';
let doubtSearchQuery = '';
let activeDoubtSessionId = null;
let doubtSocket = null;

document.addEventListener('DOMContentLoaded', async () => {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  const isTeacher = user.role === 'teacher';
  const sessionSelect = document.getElementById('doubt-session-select');
  const askForm = document.getElementById('ask-doubt-form');
  const askBox = document.getElementById('student-ask-doubt-box');
  const myFilterBtn = document.getElementById('my-doubts-filter-btn');

  if (askBox) {
    askBox.style.display = isTeacher ? 'none' : 'block';
  }
  if (myFilterBtn && !isTeacher) {
    myFilterBtn.style.display = 'inline-block';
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
        activeDoubtSessionId = sessionSelect.value;
        if (doubtSocket) doubtSocket.joinSession(activeDoubtSessionId);
        loadDoubts(activeDoubtSessionId);
      }
    });
  }

  if (sessions.length > 0) {
    activeDoubtSessionId = sessionSelect ? sessionSelect.value : sessions[0].id;
    await loadDoubts(activeDoubtSessionId);
  } else {
    const container = document.getElementById('doubts-container');
    if (container) {
      container.innerHTML =
        '<div class="card empty-state"><h4>No sessions available</h4><p>Questions will appear once a classroom session is scheduled.</p></div>';
    }
  }

  // Real-time Socket.IO Sync for Doubts & Faculty Replies
  const handleDoubtRealtime = (payload) => {
    if (!activeDoubtSessionId) return;
    if (!payload || !payload.sessionId || String(payload.sessionId) === String(activeDoubtSessionId)) {
      loadDoubts(activeDoubtSessionId, true);
    }
  };

  doubtSocket = connectRealtime(activeDoubtSessionId, {
    'doubt:created': handleDoubtRealtime,
    'doubt:resolved': handleDoubtRealtime,
  });

  // Search Box
  const searchInput = document.getElementById('doubt-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      doubtSearchQuery = e.target.value.trim().toLowerCase();
      applyDoubtFilter();
    });
  }

  // Segmented Filter Buttons
  document.querySelectorAll('[data-doubt-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-doubt-filter]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeDoubtFilter = btn.getAttribute('data-doubt-filter') || 'all';
      applyDoubtFilter();
    });
  });

  // Student Submit Doubt Form
  if (askForm) {
    askForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const questionInput = document.getElementById('doubt-question-input');
      const question = questionInput.value.trim();

      if (question.length < 5) {
        showToast('Please enter a clear question (min 5 characters).', 'error');
        return;
      }

      const sessionId = sessionSelect ? sessionSelect.value : '';
      if (!sessionId) {
        showToast('Please select a lecture session first.', 'error');
        return;
      }

      const submitBtn = askForm.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Posting...';

      const res = await apiFetch(`/doubts/session/${sessionId}`, {
        method: 'POST',
        body: JSON.stringify({ question }),
      });

      submitBtn.disabled = false;
      submitBtn.textContent = originalText;

      if (res.success) {
        showToast('Your question has been sent to faculty.', 'success');
        questionInput.value = '';
        await loadDoubts(sessionId);
      } else {
        showToast(res.error || 'Failed to submit doubt', 'error');
      }
    });
  }
});

async function loadDoubts(sessionId, silent = false) {
  const container = document.getElementById('doubts-container');
  if (!container) return;

  if (!silent) {
    container.innerHTML = '<div class="card empty-state"><p>Loading lecture questions...</p></div>';
  }

  const res = await apiFetch(`/doubts/session/${sessionId}`);
  if (!res.success) {
    container.innerHTML = `<div class="card empty-state"><p style="color:#fb7185;">${escapeHtml(
      res.error || 'Failed to load doubts'
    )}</p></div>`;
    return;
  }

  allLoadedDoubts = res.doubts || [];
  applyDoubtFilter();
}

function applyDoubtFilter() {
  const user = getCurrentUser();
  let list = allLoadedDoubts.slice();

  if (activeDoubtFilter === 'resolved') {
    list = list.filter((d) => d.is_resolved);
  } else if (activeDoubtFilter === 'pending') {
    list = list.filter((d) => !d.is_resolved);
  } else if (activeDoubtFilter === 'mine' && user) {
    list = list.filter((d) => Number(d.student_id) === Number(user.id));
  }

  if (doubtSearchQuery) {
    list = list.filter((d) => {
      const hay = `${d.question || ''} ${d.answer || ''} ${d.student_name || ''}`.toLowerCase();
      return hay.includes(doubtSearchQuery);
    });
  }

  renderDoubtsList(list);
}

function renderDoubtsList(doubts) {
  const container = document.getElementById('doubts-container');
  if (!container) return;

  const user = getCurrentUser();
  const isTeacher = user && user.role === 'teacher';

  container.innerHTML = '';

  if (doubts.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'card empty-state';
    const h4 = document.createElement('h4');
    h4.textContent = 'No questions in this view';
    const p = document.createElement('p');
    p.textContent =
      doubtSearchQuery
        ? 'No questions match your search query.'
        : activeDoubtFilter === 'all'
        ? 'No questions have been posted for this session yet.'
        : 'Switch the status filter to view other questions.';
    empty.appendChild(h4);
    empty.appendChild(p);
    container.appendChild(empty);
    return;
  }

  doubts.forEach((doubt) => {
    const card = document.createElement('div');
    card.className = 'doubt-card';

    const header = document.createElement('div');
    header.className = 'doubt-header';

    const authorGroup = document.createElement('div');
    authorGroup.className = 'doubt-author-group';

    const authorSpan = document.createElement('span');
    authorSpan.className = 'doubt-author';
    authorSpan.textContent = doubt.student_name || 'Student';

    const sep = document.createElement('span');
    sep.style.color = 'var(--text-dim)';
    sep.setAttribute('aria-hidden', 'true');
    sep.textContent = '·';

    const timeSpan = document.createElement('span');
    timeSpan.className = 'doubt-time';
    timeSpan.textContent = formatDateTime(doubt.created_at);

    authorGroup.appendChild(authorSpan);
    authorGroup.appendChild(sep);
    authorGroup.appendChild(timeSpan);

    const statusBadge = document.createElement('span');
    statusBadge.className = doubt.is_resolved ? 'badge badge-present' : 'badge badge-late';
    statusBadge.textContent = doubt.is_resolved ? 'Resolved' : 'Pending Response';

    header.appendChild(authorGroup);
    header.appendChild(statusBadge);

    const questionP = document.createElement('p');
    questionP.className = 'doubt-question';
    questionP.textContent = doubt.question;

    card.appendChild(header);
    card.appendChild(questionP);

    if (doubt.answer) {
      const answerBox = document.createElement('div');
      answerBox.className = 'doubt-answer-box';

      const title = document.createElement('div');
      title.className = 'doubt-answer-title';
      title.textContent = doubt.resolved_at
        ? `Faculty Response · ${formatDateTime(doubt.resolved_at)}`
        : 'Faculty Response';

      const answerP = document.createElement('p');
      answerP.style.color = '#e2e8f0';
      answerP.textContent = doubt.answer;

      answerBox.appendChild(title);
      answerBox.appendChild(answerP);
      card.appendChild(answerBox);
    }

    if (isTeacher && !doubt.is_resolved) {
      const answerAction = document.createElement('div');
      answerAction.style.cssText =
        'margin-top:0.75rem;padding-top:0.75rem;border-top:1px solid var(--border-subtle);';

      const answerBtn = document.createElement('button');
      answerBtn.type = 'button';
      answerBtn.className = 'btn btn-outline btn-xs';
      answerBtn.textContent = 'Provide Answer & Resolve';

      const answerForm = document.createElement('form');
      answerForm.style.display = 'none';
      answerForm.style.marginTop = '0.6rem';

      const textarea = document.createElement('textarea');
      textarea.className = 'form-textarea';
      textarea.rows = 2;
      textarea.placeholder = 'Write the official faculty explanation...';
      textarea.required = true;

      const actionsDiv = document.createElement('div');
      actionsDiv.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;margin-top:8px;';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn btn-secondary btn-xs';
      cancelBtn.textContent = 'Cancel';

      const submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.className = 'btn btn-primary btn-xs';
      submitBtn.textContent = 'Submit Answer';

      actionsDiv.appendChild(cancelBtn);
      actionsDiv.appendChild(submitBtn);
      answerForm.appendChild(textarea);
      answerForm.appendChild(actionsDiv);

      answerBtn.addEventListener('click', () => {
        answerBtn.style.display = 'none';
        answerForm.style.display = 'block';
        textarea.focus();
      });

      cancelBtn.addEventListener('click', () => {
        answerForm.style.display = 'none';
        answerBtn.style.display = 'inline-flex';
      });

      answerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const text = textarea.value.trim();
        if (!text) return;

        submitBtn.disabled = true;
        submitBtn.textContent = 'Saving...';

        const res = await apiFetch(`/doubts/${doubt.id}/resolve`, {
          method: 'PATCH',
          body: JSON.stringify({ answer: text }),
        });

        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Answer';

        if (res.success) {
          showToast('Answer recorded and doubt marked as resolved.', 'success');
          const sessionSelect = document.getElementById('doubt-session-select');
          await loadDoubts(sessionSelect ? sessionSelect.value : doubt.session_id);
        } else {
          showToast(res.error || 'Failed to resolve doubt', 'error');
        }
      });

      answerAction.appendChild(answerBtn);
      answerAction.appendChild(answerForm);
      card.appendChild(answerAction);
    }

    container.appendChild(card);
  });
}
