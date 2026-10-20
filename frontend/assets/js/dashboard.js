/**
 * ClassPulse — Dashboard Controller (Vanilla JS)
 * Course: GSS302 Web Development Fundamentals (DOM Manipulation & Calculations)
 */

document.addEventListener('DOMContentLoaded', async () => {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  // Role Gate
  const isTeacherPage = window.location.pathname.includes('teacher-dashboard');
  const isStudentPage = window.location.pathname.includes('student-dashboard');

  if (isTeacherPage && user.role !== 'teacher') {
    window.location.href = '/student-dashboard.html';
    return;
  }
  if (isStudentPage && user.role !== 'student') {
    window.location.href = '/teacher-dashboard.html';
    return;
  }

  // --- FETCH APPLICATION STATE ---
  await loadDashboardData();

  // Teacher Create Session Modal Setup
  const createSessionBtn = document.getElementById('open-create-session-modal');
  const modal = document.getElementById('create-session-modal');
  const closeBtn = document.getElementById('close-create-session-modal');
  const sessionForm = document.getElementById('create-session-form');

  if (createSessionBtn && modal) {
    createSessionBtn.addEventListener('click', () => {
      modal.classList.add('open');
    });
  }

  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => {
      modal.classList.remove('open');
    });
  }

  if (sessionForm) {
    sessionForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = document.getElementById('session-title').value.trim();
      const courseCode = document.getElementById('session-course-code').value;
      const scheduledAt = document.getElementById('session-datetime').value;

      if (!title || !courseCode) {
        showToast('Please specify both lecture topic and course code.', 'error');
        return;
      }

      const res = await apiFetch('/sessions', {
        method: 'POST',
        body: JSON.stringify({
          title,
          course_code: courseCode,
          scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : new Date().toISOString(),
        }),
      });

      if (res.success) {
        showToast('Classroom lecture scheduled successfully!', 'success');
        modal.classList.remove('open');
        sessionForm.reset();
        loadDashboardData();
      } else {
        showToast(res.error || 'Failed to create session', 'error');
      }
    });
  }
});

async function loadDashboardData() {
  const user = getCurrentUser();

  // 1. Fetch Sessions
  const sessionsRes = await apiFetch('/sessions');
  const sessions = sessionsRes.sessions || [];

  // 2. Fetch Analytics
  const analyticsRes = await apiFetch('/analytics/overview');
  const analytics = analyticsRes.analytics || {};

  // Render Role-Specific Metrics
  if (user.role === 'teacher') {
    renderTeacherDashboard(sessions, analytics);
  } else {
    // 3. Fetch Student Attendance Stats
    const attRes = await apiFetch('/attendance/student');
    const studentStats = attRes.stats || { percentage: 0, presentCount: 0, totalSessions: 0 };
    renderStudentDashboard(sessions, studentStats);
  }
}

function renderTeacherDashboard(sessions, analytics) {
  // Metric Counters
  const enrolledEl = document.getElementById('metric-total-students');
  if (enrolledEl) enrolledEl.textContent = analytics.totalStudents || '0';

  const avgAttendanceEl = document.getElementById('metric-avg-attendance');
  const avgProgressEl = document.getElementById('teacher-avg-progress');
  const overallRate = analytics.overallAttendanceRate || 0;
  if (avgAttendanceEl) avgAttendanceEl.textContent = `${overallRate}%`;
  if (avgProgressEl) {
    avgProgressEl.style.width = `${Math.min(100, Math.max(0, overallRate))}%`;
    avgProgressEl.className = overallRate < 75 ? 'attendance-progress-fill rose' : 'attendance-progress-fill emerald';
  }

  const doubtsRateEl = document.getElementById('metric-doubt-resolution');
  if (doubtsRateEl) doubtsRateEl.textContent = `${analytics.doubtResolutionRate || 0}%`;

  const activeLecturesEl = document.getElementById('metric-active-lectures');
  if (activeLecturesEl) activeLecturesEl.textContent = analytics.activeSessions || '0';

  // Render Sessions Table / Cards
  const container = document.getElementById('dashboard-sessions-list');
  if (container) {
    container.innerHTML = '';
    if (sessions.length === 0) {
      container.innerHTML = '<p class="text-dim text-center py-4">No lecture sessions scheduled.</p>';
      return;
    }

    sessions.slice(0, 5).forEach((sess) => {
      const row = document.createElement('div');
      row.className = 'doubt-card';
      row.style.marginBottom = '0.75rem';

      const statusBadge =
        sess.status === 'active'
          ? '<span class="badge badge-present">● Live Active</span>'
          : sess.status === 'completed'
          ? '<span class="badge badge-active">Completed</span>'
          : '<span class="badge badge-late">Scheduled</span>';

      row.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.35rem;">
          <span style="font-family:var(--font-mono);font-size:0.75rem;font-weight:700;color:var(--primary-light);">[${escapeHtml(sess.course_code)}]</span>
          ${statusBadge}
        </div>
        <h4 style="font-size:0.9375rem;color:white;margin-bottom:0.25rem;">${escapeHtml(sess.title)}</h4>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.75rem;color:var(--text-muted);margin-top:0.5rem;border-top:1px solid var(--border-subtle);padding-top:0.5rem;">
          <span>👥 Attendance: ${sess.present_count || 0} students</span>
          <a href="/attendance.html?session=${sess.id}" class="btn btn-outline btn-sm">Take Attendance</a>
        </div>
      `;
      container.appendChild(row);
    });
  }

  // Render At-Risk Cohort Table (< 75%)
  const riskContainer = document.getElementById('risk-students-tbody');
  if (riskContainer && analytics.studentRiskList) {
    riskContainer.innerHTML = '';
    const atRisk = analytics.studentRiskList.filter((s) => s.isAtRisk);

    if (atRisk.length === 0) {
      riskContainer.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:1rem;">All students satisfy the mandatory 75% attendance criteria.</td></tr>';
      return;
    }

    atRisk.forEach((st) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="font-weight:600;color:white;">${escapeHtml(st.name)}</td>
        <td style="font-family:var(--font-mono);color:var(--text-muted);">${escapeHtml(st.email)}</td>
        <td>${st.attended} / ${st.total}</td>
        <td><span class="badge badge-absent">${st.percentage}%</span></td>
      `;
      riskContainer.appendChild(tr);
    });
  }
}

function renderStudentDashboard(sessions, stats) {
  // Student Gauge Metrics
  const attRateEl = document.getElementById('student-attendance-rate');
  const attProgressEl = document.getElementById('student-attendance-progress');
  if (attRateEl) {
    attRateEl.textContent = `${stats.percentage}%`;
    attRateEl.className = stats.percentage < 75 ? 'metric-value rose' : 'metric-value emerald';
  }
  if (attProgressEl) {
    attProgressEl.style.width = `${Math.min(100, Math.max(0, stats.percentage))}%`;
    attProgressEl.className = stats.percentage < 75 ? 'attendance-progress-fill rose' : 'attendance-progress-fill emerald';
  }

  const attendedEl = document.getElementById('student-attended-count');
  if (attendedEl) attendedEl.textContent = `${stats.presentCount} / ${stats.totalSessions}`;

  const lateEl = document.getElementById('student-late-count');
  if (lateEl) lateEl.textContent = stats.lateCount || '0';

  const statusText = document.getElementById('student-compliance-status');
  if (statusText) {
    if (stats.percentage < 75) {
      statusText.innerHTML = '<span class="badge badge-absent">⚠️ Below 75% Criteria</span>';
    } else {
      statusText.innerHTML = '<span class="badge badge-present">✅ Criteria Satisfied</span>';
    }
  }

  // Active Lecture Banner
  const activeLectureBanner = document.getElementById('student-active-lecture-banner');
  const activeSess = sessions.find((s) => s.status === 'active');
  if (activeLectureBanner) {
    if (activeSess) {
      activeLectureBanner.style.display = 'block';
      const titleEl = document.getElementById('active-lecture-title');
      if (titleEl) titleEl.textContent = `[${activeSess.course_code}] ${activeSess.title}`;
    } else {
      activeLectureBanner.style.display = 'none';
    }
  }

  // Sessions List for Students
  const container = document.getElementById('student-sessions-list');
  if (container) {
    container.innerHTML = '';
    sessions.forEach((sess) => {
      const card = document.createElement('div');
      card.className = 'doubt-card';
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;margin-bottom:0.25rem;">
          <span style="font-family:var(--font-mono);font-size:0.75rem;font-weight:700;color:var(--primary-light);">[${escapeHtml(sess.course_code)}]</span>
          <span class="badge ${sess.status === 'active' ? 'badge-present' : 'badge-active'}">${sess.status}</span>
        </div>
        <h4 style="font-size:0.9375rem;color:white;margin-bottom:0.25rem;">${escapeHtml(sess.title)}</h4>
        <p style="font-size:0.8125rem;color:var(--text-muted);margin-bottom:0.75rem;">Faculty: ${escapeHtml(sess.teacher_name || 'Department Faculty')}</p>
        <div style="display:flex;gap:0.5rem;">
          <a href="/polls.html?session=${sess.id}" class="btn btn-outline btn-sm">Interactive Polls</a>
          <a href="/doubts.html?session=${sess.id}" class="btn btn-secondary btn-sm">Ask Doubt</a>
        </div>
      `;
      container.appendChild(card);
    });
  }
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
