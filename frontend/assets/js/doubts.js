/**
 * ClassPulse — Doubts & Discussion Controller (Vanilla JS)
 * Course: GSS302 Web Development Fundamentals (Safe DOM textContent, Filtering)
 */

document.addEventListener('DOMContentLoaded', async () => {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  const isTeacher = user.role === 'teacher';
  const sessionSelect = document.getElementById('doubt-session-select');
  const doubtsContainer = document.getElementById('doubts-container');
  const askForm = document.getElementById('ask-doubt-form');
  const askBox = document.getElementById('student-ask-doubt-box');

  if (askBox) {
    askBox.style.display = isTeacher ? 'none' : 'block';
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
      loadDoubts(sessionSelect.value);
    });
  }

  if (sessions.length > 0) {
    const initialId = sessionSelect ? sessionSelect.value : sessions[0].id;
    loadDoubts(initialId);
  }

  // Filter Buttons
  let currentFilter = 'all';
  document.querySelectorAll('[data-doubt-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-doubt-filter]').forEach((b) => b.classList.remove('btn-primary'));
      document.querySelectorAll('[data-doubt-filter]').forEach((b) => b.classList.add('btn-secondary'));
      btn.classList.remove('btn-secondary');
      btn.classList.add('btn-primary');
      currentFilter = btn.getAttribute('data-doubt-filter');
      filterDoubts(currentFilter);
    });
  });

  // Student Post Doubt Form
  if (askForm) {
    askForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const questionInput = document.getElementById('doubt-question-input');
      const question = questionInput.value.trim();

      if (question.length < 5) {
        showToast('Please enter a clear question (min 5 characters).', 'error');
        return;
      }

      const sessionId = sessionSelect ? sessionSelect.value : sessions[0].id;
      const res = await apiFetch(`/doubts/session/${sessionId}`, {
        method: 'POST',
        body: JSON.stringify({ question }),
      });

      if (res.success) {
        showToast('Your question has been sent to faculty!', 'success');
        questionInput.value = '';
        loadDoubts(sessionId);
      } else {
        showToast(res.error || 'Failed to submit doubt', 'error');
      }
    });
  }
});

let allLoadedDoubts = [];

async function loadDoubts(sessionId) {
  const container = document.getElementById('doubts-container');
  if (!container) return;

  container.innerHTML = '<p class="text-dim text-center py-4">Loading questions...</p>';

  const res = await apiFetch(`/doubts/session/${sessionId}`);
  if (!res.success) {
    container.innerHTML = `<p style="color:#fb7185;text-align:center;">${res.error || 'Failed to load doubts'}</p>`;
    return;
  }

  allLoadedDoubts = res.doubts || [];
  renderDoubtsList(allLoadedDoubts);
}

function filterDoubts(status) {
  if (status === 'all') {
    renderDoubtsList(allLoadedDoubts);
  } else if (status === 'resolved') {
    renderDoubtsList(allLoadedDoubts.filter((d) => d.is_resolved));
  } else if (status === 'pending') {
    renderDoubtsList(allLoadedDoubts.filter((d) => !d.is_resolved));
  }
}

function renderDoubtsList(doubts) {
  const container = document.getElementById('doubts-container');
  if (!container) return;

  const user = getCurrentUser();
  const isTeacher = user && user.role === 'teacher';

  container.innerHTML = '';

  if (doubts.length === 0) {
    container.innerHTML = `
      <div class="card text-center" style="padding:2.5rem 1rem;">
        <h4 style="color:white;margin-bottom:0.5rem;">No questions in this section</h4>
        <p class="text-dim">Post the first question or select another filter.</p>
      </div>
    `;
    return;
  }

  doubts.forEach((doubt) => {
    const card = document.createElement('div');
    card.className = 'doubt-card';

    // Safe DOM construction (GSS302 textContent standard)
    const header = document.createElement('div');
    header.className = 'doubt-header';

    const authorSpan = document.createElement('span');
    authorSpan.className = 'doubt-author';
    authorSpan.textContent = doubt.student_name || 'Student';

    const statusBadge = document.createElement('span');
    statusBadge.className = doubt.is_resolved ? 'badge badge-present' : 'badge badge-late';
    statusBadge.textContent = doubt.is_resolved ? 'Resolved' : 'Pending Response';

    header.appendChild(authorSpan);
    header.appendChild(statusBadge);

    const questionP = document.createElement('p');
    questionP.className = 'doubt-question';
    questionP.textContent = doubt.question;

    card.appendChild(header);
    card.appendChild(questionP);

    // Faculty Answer Box
    if (doubt.answer) {
      const answerBox = document.createElement('div');
      answerBox.className = 'doubt-answer-box';

      const title = document.createElement('div');
      title.className = 'doubt-answer-title';
      title.textContent = 'Faculty Official Explanation:';

      const answerP = document.createElement('p');
      answerP.style.color = '#e2e8f0';
      answerP.textContent = doubt.answer;

      answerBox.appendChild(title);
      answerBox.appendChild(answerP);
      card.appendChild(answerBox);
    }

    // Teacher Answer Form
    if (isTeacher && !doubt.is_resolved) {
      const answerAction = document.createElement('div');
      answerAction.style.cssText = 'margin-top:0.75rem;padding-top:0.75rem;border-top:1px solid var(--border-subtle);';

      const answerBtn = document.createElement('button');
      answerBtn.className = 'btn btn-outline btn-sm';
      answerBtn.textContent = '+ Provide Answer & Resolve';

      const answerForm = document.createElement('form');
      answerForm.style.display = 'none';
      answerForm.style.marginTop = '0.5rem';

      const textarea = document.createElement('textarea');
      textarea.className = 'form-textarea';
      textarea.rows = 2;
      textarea.placeholder = 'Type authoritative faculty response...';
      textarea.required = true;

      const actionsDiv = document.createElement('div');
      actionsDiv.style.cssText = 'display:flex;justify-content:flex-end;gap:6px;margin-top:6px;';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn btn-secondary btn-sm';
      cancelBtn.textContent = 'Cancel';

      const submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.className = 'btn btn-primary btn-sm';
      submitBtn.textContent = 'Submit Answer';

      actionsDiv.appendChild(cancelBtn);
      actionsDiv.appendChild(submitBtn);
      answerForm.appendChild(textarea);
      answerForm.appendChild(actionsDiv);

      answerBtn.addEventListener('click', () => {
        answerBtn.style.display = 'none';
        answerForm.style.display = 'block';
      });

      cancelBtn.addEventListener('click', () => {
        answerForm.style.display = 'none';
        answerBtn.style.display = 'inline-flex';
      });

      answerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const text = textarea.value.trim();
        if (!text) return;

        const res = await apiFetch(`/doubts/${doubt.id}/resolve`, {
          method: 'PATCH',
          body: JSON.stringify({ answer: text }),
        });

        if (res.success) {
          showToast('Answer recorded and doubt marked as resolved!', 'success');
          const sessionSelect = document.getElementById('doubt-session-select');
          loadDoubts(sessionSelect ? sessionSelect.value : doubt.session_id);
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
