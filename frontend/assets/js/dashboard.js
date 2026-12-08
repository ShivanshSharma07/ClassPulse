/**
 * ClassPulse — Dashboard Controller (Vanilla ES6+)
 * Handles Faculty & Student Dashboards, Courses, Sessions, Self-Check-In,
 * Database-Driven Analytics Charts, GSS302 Syllabus Tracker, and Real-Time Socket.IO updates.
 */

let cachedSessions = [];
let cachedAnalytics = {};
let cachedCourses = [];
let cachedRoster = [];
let cachedSyllabus = { items: [], progressPercent: 0, completedCount: 0, totalCount: 0 };
let activeSessionFilter = 'all';
let activeRosterFilter = 'risk';
let realtimeClient = null;
let realtimeRefreshTimer = null;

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

  await loadDashboardData();

  // Connect real-time Socket.IO updates (debounced so rapid events batch cleanly)
  const scheduleRefresh = () => {
    clearTimeout(realtimeRefreshTimer);
    realtimeRefreshTimer = setTimeout(() => {
      loadDashboardData();
    }, 250);
  };

  realtimeClient = connectRealtime(null, {
    'session:updated': scheduleRefresh,
    'attendance:updated': scheduleRefresh,
    'attendance:window': scheduleRefresh,
    'poll:created': scheduleRefresh,
    'poll:updated': scheduleRefresh,
    'poll:deleted': scheduleRefresh,
    'quiz:created': scheduleRefresh,
    'quiz:updated': scheduleRefresh,
    'quiz:submitted': scheduleRefresh,
    'quiz:deleted': scheduleRefresh,
    'doubt:created': scheduleRefresh,
    'doubt:resolved': scheduleRefresh,
    'course:updated': scheduleRefresh,
    'syllabus:updated': scheduleRefresh,
  });

  // Teacher Session Status Filter Tabs
  document.querySelectorAll('[data-session-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-session-filter]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeSessionFilter = btn.getAttribute('data-session-filter') || 'all';
      renderTeacherSessionsList(cachedSessions);
    });
  });

  // Teacher Roster Filter Tabs (At-Risk vs All Enrolled)
  document.querySelectorAll('[data-roster-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-roster-filter]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeRosterFilter = btn.getAttribute('data-roster-filter') || 'risk';
      renderTeacherRosterTable(cachedRoster);
    });
  });

  setupCreateSessionModal();
  setupCreateCourseModal();
  setupEditCourseModal();
  setupCourseStudentsModal();
  setupEditSessionModal();
});

function setupCreateSessionModal() {
  const createSessionBtn = document.getElementById('open-create-session-modal');
  const modal = document.getElementById('create-session-modal');
  const closeBtn = document.getElementById('close-create-session-modal');
  const cancelBtn = document.getElementById('cancel-create-session-modal');
  const sessionForm = document.getElementById('create-session-form');

  const closeModal = () => {
    if (modal) modal.classList.remove('open');
  };

  if (createSessionBtn && modal) {
    createSessionBtn.addEventListener('click', () => {
      const dtInput = document.getElementById('session-datetime');
      if (dtInput && !dtInput.value) {
        const now = new Date();
        now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
        dtInput.value = now.toISOString().slice(0, 16);
      }
      modal.classList.add('open');
    });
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

  if (sessionForm) {
    sessionForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = document.getElementById('session-title').value.trim();
      const courseCode = document.getElementById('session-course-code').value;
      const scheduledAt = document.getElementById('session-datetime').value;

      if (title.length < 3 || !courseCode) {
        showToast('Please enter a valid lecture topic (min 3 characters) and course code.', 'error');
        return;
      }

      const submitBtn = sessionForm.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Scheduling...';

      const res = await apiFetch('/sessions', {
        method: 'POST',
        body: JSON.stringify({
          title,
          course_code: courseCode,
          scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : new Date().toISOString(),
        }),
      });

      submitBtn.disabled = false;
      submitBtn.textContent = originalText;

      if (res.success) {
        showToast('Classroom lecture scheduled successfully.', 'success');
        closeModal();
        sessionForm.reset();
        await loadDashboardData();
      } else {
        showToast(res.error || 'Failed to create session', 'error');
      }
    });
  }
}

function setupCreateCourseModal() {
  const openBtn1 = document.getElementById('open-create-course-modal');
  const openBtn2 = document.getElementById('open-create-course-modal-secondary');
  const modal = document.getElementById('create-course-modal');
  const closeBtn = document.getElementById('close-create-course-modal');
  const cancelBtn = document.getElementById('cancel-create-course-modal');
  const courseForm = document.getElementById('create-course-form');

  if (!modal) return;
  const openModal = () => modal.classList.add('open');
  const closeModal = () => modal.classList.remove('open');

  if (openBtn1) openBtn1.addEventListener('click', openModal);
  if (openBtn2) openBtn2.addEventListener('click', openModal);
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
  });

  if (courseForm) {
    courseForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = document.getElementById('course-code-input').value.trim();
      const title = document.getElementById('course-title-input').value.trim();
      const semester = document.getElementById('course-semester-input').value.trim();
      const department = document.getElementById('course-dept-input').value.trim();

      if (code.length < 2 || title.length < 3) {
        showToast('Please provide a valid course code and title.', 'error');
        return;
      }

      const submitBtn = courseForm.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Creating...';

      const res = await apiFetch('/courses', {
        method: 'POST',
        body: JSON.stringify({ code, title, semester, department }),
      });

      submitBtn.disabled = false;
      submitBtn.textContent = originalText;

      if (res.success) {
        showToast(`Course ${res.course.code} added successfully.`, 'success');
        closeModal();
        courseForm.reset();
        const semEl = document.getElementById('course-semester-input');
        const deptEl = document.getElementById('course-dept-input');
        if (semEl) semEl.value = 'Semester 6';
        if (deptEl) deptEl.value = 'Computer Science & Engineering';
        await loadDashboardData();
      } else {
        showToast(res.error || 'Failed to create course', 'error');
      }
    });
  }
}

async function loadDashboardData() {
  const user = getCurrentUser();
  if (!user) return;

  if (user.role === 'teacher') {
    const [sessionsRes, analyticsRes, coursesRes, rosterRes, syllabusRes] = await Promise.all([
      apiFetch('/sessions'),
      apiFetch('/analytics/overview'),
      apiFetch('/courses'),
      apiFetch('/courses/roster/students'),
      apiFetch('/syllabus'),
    ]);

    cachedSessions = sessionsRes.sessions || [];
    cachedAnalytics = analyticsRes.analytics || {};
    cachedCourses = coursesRes.courses || [];
    cachedRoster = rosterRes.students || [];
    cachedSyllabus = syllabusRes.success
      ? syllabusRes
      : { items: [], progressPercent: 0, completedCount: 0, totalCount: 0 };

    populateCourseDropdown(cachedCourses);
    renderTeacherDashboard(cachedSessions, cachedAnalytics, cachedCourses, cachedRoster, cachedSyllabus);
  } else {
    const [sessionsRes, studentAnalyticsRes] = await Promise.all([
      apiFetch('/sessions'),
      apiFetch('/analytics/student'),
    ]);

    cachedSessions = sessionsRes.sessions || [];
    const insights = studentAnalyticsRes.insights || {};
    renderStudentDashboard(cachedSessions, insights);
  }
}

function setupEditCourseModal() {
  const modal = document.getElementById('edit-course-modal');
  const closeBtn = document.getElementById('close-edit-course-modal');
  const cancelBtn = document.getElementById('cancel-edit-course-modal');
  const form = document.getElementById('edit-course-form');
  if (!modal || !form) return;

  const closeModal = () => modal.classList.remove('open');
  closeBtn?.addEventListener('click', closeModal);
  cancelBtn?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const courseId = document.getElementById('edit-course-id').value;
    const title = document.getElementById('edit-course-title').value.trim();
    const semester = document.getElementById('edit-course-semester').value.trim();
    const department = document.getElementById('edit-course-dept').value.trim();

    if (title.length < 3) {
      showToast('Course title must be at least 3 characters.', 'error');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const orig = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving...';

    const res = await apiFetch(`/courses/${courseId}`, {
      method: 'PUT',
      body: JSON.stringify({ title, semester, department }),
    });

    submitBtn.disabled = false;
    submitBtn.textContent = orig;

    if (res.success) {
      showToast(res.message || 'Course updated successfully.', 'success');
      closeModal();
      await loadDashboardData();
    } else {
      showToast(res.error || 'Failed to update course', 'error');
    }
  });
}

function openEditCourseModal(course) {
  const modal = document.getElementById('edit-course-modal');
  if (!modal || !course) return;
  document.getElementById('edit-course-id').value = String(course.id);
  document.getElementById('edit-course-code').value = course.code || '';
  document.getElementById('edit-course-title').value = course.title || '';
  document.getElementById('edit-course-semester').value = course.semester || 'Semester 6';
  document.getElementById('edit-course-dept').value = course.department || 'Computer Science & Engineering';
  modal.classList.add('open');
}

function setupCourseStudentsModal() {
  const modal = document.getElementById('course-students-modal');
  const closeBtn = document.getElementById('close-course-students-modal');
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

async function openCourseStudentsModal(course) {
  const modal = document.getElementById('course-students-modal');
  const titleEl = document.getElementById('course-students-modal-title');
  const subEl = document.getElementById('course-students-modal-subtitle');
  const tbody = document.getElementById('course-students-tbody');
  if (!modal || !tbody || !course) return;

  if (titleEl) titleEl.textContent = `${course.code} — Enrolled Students`;
  if (subEl) subEl.textContent = course.title || '';
  tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:1.25rem;color:var(--text-muted);">Loading enrolled students...</td></tr>';
  modal.classList.add('open');

  const res = await apiFetch(`/courses/${course.id}/students`);
  if (!res.success) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:1.25rem;color:#fb7185;">${escapeHtml(res.error || 'Unable to load students')}</td></tr>`;
    return;
  }

  const students = Array.isArray(res.students) ? res.students : [];
  if (subEl) subEl.textContent = `${course.title} · ${students.length} enrolled student${students.length === 1 ? '' : 's'}`;
  tbody.innerHTML = '';
  if (students.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:1.25rem;color:var(--text-muted);">No students enrolled in this course yet.</td></tr>';
    return;
  }

  students.forEach((st) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="font-weight:600;color:white;">${escapeHtml(st.name)}</td>
      <td style="font-family:var(--font-mono);font-size:0.78rem;color:var(--primary-light);">${escapeHtml(st.roll_no || '—')}</td>
      <td style="font-family:var(--font-mono);font-size:0.78rem;color:var(--text-muted);">${escapeHtml(st.email)}</td>
      <td style="text-align:right;"><span class="badge ${st.isAtRisk ? 'badge-absent' : 'badge-present'}">${st.attendancePercentage ?? 0}%</span></td>
    `;
    tbody.appendChild(tr);
  });
}

function setupEditSessionModal() {
  const modal = document.getElementById('edit-session-modal');
  const closeBtn = document.getElementById('close-edit-session-modal');
  const cancelBtn = document.getElementById('cancel-edit-session-modal');
  const form = document.getElementById('edit-session-form');
  if (!modal || !form) return;

  const closeModal = () => modal.classList.remove('open');
  closeBtn?.addEventListener('click', closeModal);
  cancelBtn?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const sessionId = document.getElementById('edit-session-id').value;
    const title = document.getElementById('edit-session-title').value.trim();
    const courseCode = document.getElementById('edit-session-course-code').value;
    const scheduledAt = document.getElementById('edit-session-datetime').value;

    if (title.length < 3 || !courseCode) {
      showToast('Please provide a valid lecture title and course code.', 'error');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const orig = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving...';

    const res = await apiFetch(`/sessions/${sessionId}`, {
      method: 'PUT',
      body: JSON.stringify({
        title,
        course_code: courseCode,
        scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
      }),
    });

    submitBtn.disabled = false;
    submitBtn.textContent = orig;

    if (res.success) {
      showToast('Lecture session updated successfully.', 'success');
      closeModal();
      await loadDashboardData();
    } else {
      showToast(res.error || 'Failed to update lecture session', 'error');
    }
  });
}

function openEditSessionModal(sess) {
  const modal = document.getElementById('edit-session-modal');
  if (!modal || !sess) return;
  document.getElementById('edit-session-id').value = String(sess.id);
  document.getElementById('edit-session-title').value = sess.title || '';
  const codeSel = document.getElementById('edit-session-course-code');
  if (codeSel) {
    if (!Array.from(codeSel.options).some((o) => o.value === sess.course_code)) {
      const opt = document.createElement('option');
      opt.value = sess.course_code;
      opt.textContent = sess.course_code;
      codeSel.appendChild(opt);
    }
    codeSel.value = sess.course_code;
  }
  const dtInput = document.getElementById('edit-session-datetime');
  if (dtInput && sess.scheduled_at) {
    const d = new Date(sess.scheduled_at);
    if (!Number.isNaN(d.getTime())) {
      d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
      dtInput.value = d.toISOString().slice(0, 16);
    }
  }
  modal.classList.add('open');
}

function populateCourseDropdown(courses) {
  ['session-course-code', 'edit-session-course-code'].forEach((selectId) => {
    const select = document.getElementById(selectId);
    if (!select || !Array.isArray(courses) || courses.length === 0) return;
    const current = select.value;
    select.innerHTML = '';
    courses.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.code;
      opt.textContent = `${c.code} (${c.title})`;
      select.appendChild(opt);
    });
    if (current && courses.some((c) => c.code === current)) {
      select.value = current;
    }
  });
}

function renderTeacherDashboard(sessions, analytics, courses, roster, syllabus) {
  const enrolledEl = document.getElementById('metric-total-students');
  if (enrolledEl) enrolledEl.textContent = String(analytics.totalStudents ?? roster.length ?? 0);

  const coursesSubEl = document.getElementById('metric-courses-subtext');
  if (coursesSubEl) {
    coursesSubEl.textContent = `Across ${courses.length} active department course${courses.length === 1 ? '' : 's'}`;
  }

  const avgAttendanceEl = document.getElementById('metric-avg-attendance');
  const avgProgressEl = document.getElementById('teacher-avg-progress');
  const overallRate = analytics.overallAttendanceRate ?? 0;
  if (avgAttendanceEl) avgAttendanceEl.textContent = `${overallRate}%`;
  if (avgProgressEl) {
    avgProgressEl.style.width = `${Math.min(100, Math.max(0, overallRate))}%`;
    avgProgressEl.className =
      overallRate < 75 ? 'attendance-progress-fill rose' : 'attendance-progress-fill emerald';
  }

  const doubtsRateEl = document.getElementById('metric-doubt-resolution');
  if (doubtsRateEl) doubtsRateEl.textContent = `${analytics.doubtResolutionRate ?? 0}%`;

  const engSubEl = document.getElementById('metric-engagement-subtext');
  if (engSubEl) {
    engSubEl.textContent = `Resolved ${analytics.resolvedDoubts ?? 0}/${analytics.totalDoubts ?? 0} doubts · ${analytics.totalResponses ?? 0} poll votes`;
  }

  const activeLecturesEl = document.getElementById('metric-active-lectures');
  if (activeLecturesEl) activeLecturesEl.textContent = String(analytics.activeSessions ?? 0);

  const pollsSubEl = document.getElementById('metric-polls-subtext');
  if (pollsSubEl) {
    pollsSubEl.textContent = `${analytics.totalSessions ?? sessions.length} sessions · ${analytics.totalPolls ?? 0} polls · ${analytics.totalQuizzes ?? 0} quizzes`;
  }

  renderTeacherSessionsList(sessions);
  renderTeacherAnalyticsCharts(analytics);
  renderTeacherCoursesGrid(courses);
  renderSyllabusTracker('teacher', syllabus);
  renderTeacherRosterTable(roster);
}

function renderTeacherSessionsList(sessions) {
  const container = document.getElementById('dashboard-sessions-list');
  if (!container) return;

  container.innerHTML = '';
  const filtered =
    activeSessionFilter === 'all'
      ? sessions
      : sessions.filter((s) => s.status === activeSessionFilter);

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h4>No matching lecture sessions</h4>
        <p>Schedule a new lecture or switch the status filter above.</p>
      </div>
    `;
    return;
  }

  filtered.forEach((sess) => {
    const row = document.createElement('div');
    row.className = 'session-row';

    const statusBadgeClass =
      sess.status === 'active'
        ? 'badge-present'
        : sess.status === 'completed'
        ? 'badge-active'
        : sess.status === 'cancelled'
        ? 'badge-absent'
        : 'badge-late';

    const statusLabel =
      sess.status === 'active'
        ? 'Live Active'
        : sess.status.charAt(0).toUpperCase() + sess.status.slice(1);

    const checkInBadge = sess.attendance_open
      ? '<span class="badge badge-present" style="font-size:0.68rem;">Check-In Open</span>'
      : '';

    const statusButtons = [];
    if (sess.status !== 'active') {
      statusButtons.push(
        `<button type="button" class="btn btn-emerald btn-xs" data-status-action="active" data-session-id="${sess.id}">Start Live</button>`
      );
    }
    if (sess.status === 'active') {
      statusButtons.push(
        `<button type="button" class="btn ${sess.attendance_open ? 'btn-secondary' : 'btn-emerald'} btn-xs" data-window-action="${sess.attendance_open ? 'close' : 'open'}" data-session-id="${sess.id}">${
          sess.attendance_open ? 'Close Check-In' : 'Open Check-In'
        }</button>`
      );
    }
    if (sess.status === 'active' || sess.status === 'scheduled') {
      statusButtons.push(
        `<button type="button" class="btn btn-secondary btn-xs" data-status-action="completed" data-session-id="${sess.id}">Complete</button>`
      );
      statusButtons.push(
        `<button type="button" class="btn btn-secondary btn-xs" data-status-action="cancelled" data-session-id="${sess.id}">Cancel</button>`
      );
    }

    row.innerHTML = `
      <div class="session-meta-line">
        <div style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap;">
          <span style="font-family:var(--font-mono);font-size:0.78rem;font-weight:700;color:var(--primary-light);">${escapeHtml(sess.course_code)}</span>
          <span style="color:var(--text-dim);">·</span>
          <span class="doubt-time">${escapeHtml(formatDateTime(sess.scheduled_at))}</span>
          ${checkInBadge}
        </div>
        <span class="badge ${statusBadgeClass}">${escapeHtml(statusLabel)}</span>
      </div>
      <h4 style="font-size:0.96rem;color:white;margin-bottom:0.25rem;">${escapeHtml(sess.title)}</h4>
      <div class="session-footer-line">
        <span class="tabular-nums">Attendance: <strong>${sess.present_count || 0}</strong> · Polls: <strong>${sess.polls_count || 0}</strong> · Doubts: <strong>${sess.doubts_count || 0}</strong></span>
        <div class="session-actions">
          ${statusButtons.join('')}
          <button type="button" class="btn btn-outline btn-xs" data-edit-session="${sess.id}">Edit</button>
          <a href="/attendance.html?session=${sess.id}" class="btn btn-outline btn-xs">Attendance</a>
          <a href="/polls.html?session=${sess.id}" class="btn btn-outline btn-xs">Polls</a>
          <a href="/quizzes.html?session=${sess.id}" class="btn btn-outline btn-xs">Quizzes</a>
          <a href="/doubts.html?session=${sess.id}" class="btn btn-outline btn-xs">Doubts</a>
          <button type="button" class="btn btn-danger btn-xs" data-delete-session="${sess.id}">Delete</button>
        </div>
      </div>
    `;

    row.querySelector('[data-edit-session]')?.addEventListener('click', () => {
      openEditSessionModal(sess);
    });

    row.querySelectorAll('[data-status-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextStatus = btn.getAttribute('data-status-action');
        const sessId = btn.getAttribute('data-session-id');
        btn.disabled = true;
        const res = await apiFetch(`/sessions/${sessId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        });
        btn.disabled = false;
        if (res.success) {
          showToast(`Session marked as ${nextStatus}.`, 'success');
          await loadDashboardData();
        } else {
          showToast(res.error || 'Failed to update session status', 'error');
        }
      });
    });

    row.querySelectorAll('[data-window-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const isOpen = btn.getAttribute('data-window-action') === 'open';
        const sessId = btn.getAttribute('data-session-id');
        btn.disabled = true;
        const res = await apiFetch(`/sessions/${sessId}/attendance-window`, {
          method: 'PATCH',
          body: JSON.stringify({ is_open: isOpen }),
        });
        btn.disabled = false;
        if (res.success) {
          showToast(res.message || 'Check-in window updated.', 'success');
          await loadDashboardData();
        } else {
          showToast(res.error || 'Failed to toggle check-in window', 'error');
        }
      });
    });

    const delBtn = row.querySelector('[data-delete-session]');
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
        const sessId = delBtn.getAttribute('data-delete-session');
        delBtn.disabled = true;
        const res = await apiFetch(`/sessions/${sessId}`, { method: 'DELETE' });
        if (res.success) {
          showToast('Session deleted.', 'info');
          await loadDashboardData();
        } else {
          delBtn.disabled = false;
          showToast(res.error || 'Failed to delete session', 'error');
        }
      });
    }

    container.appendChild(row);
  });
}

function renderTeacherAnalyticsCharts(analytics) {
  const engBadge = document.getElementById('analytics-engagement-badge');
  if (engBadge) engBadge.textContent = `Engagement: ${analytics.engagementRate ?? 0}%`;

  const pollBadge = document.getElementById('analytics-poll-rate-badge');
  if (pollBadge) pollBadge.textContent = `Poll Rate: ${analytics.pollParticipationRate ?? 0}%`;

  const quizBadge = document.getElementById('analytics-quiz-avg-badge');
  if (quizBadge) {
    quizBadge.textContent = `Quiz Avg: ${analytics.avgQuizScorePercent ?? 0}% (${analytics.totalQuizAttempts ?? 0} attempts)`;
  }

  const courseChart = document.getElementById('course-analytics-chart');
  if (courseChart) {
    const courseStats = Array.isArray(analytics.courseStats) ? analytics.courseStats : [];
    courseChart.innerHTML = '';
    if (courseStats.length === 0) {
      courseChart.innerHTML = '<div class="empty-state"><p>No course metrics available yet.</p></div>';
    } else {
      courseStats.forEach((cs) => {
        const fillClass = cs.attendanceRate >= 75 ? 'emerald' : cs.attendanceRate >= 50 ? 'amber' : 'rose';
        const row = document.createElement('div');
        row.className = 'analytics-bar-row';
        row.innerHTML = `
          <div class="analytics-bar-header">
            <span class="analytics-bar-label">${escapeHtml(cs.code)} · ${escapeHtml(cs.title)}</span>
            <span class="analytics-bar-meta">${cs.attendanceRate}% att · ${cs.pollVotes} votes · ${cs.doubtsCount} doubts</span>
          </div>
          <div class="analytics-bar-track">
            <div class="analytics-bar-fill ${fillClass}" style="width:${Math.min(100, Math.max(0, cs.attendanceRate))}%;"></div>
          </div>
        `;
        courseChart.appendChild(row);
      });
    }
  }

  const trendChart = document.getElementById('session-trends-chart');
  if (trendChart) {
    const trends = Array.isArray(analytics.sessionTrends) ? analytics.sessionTrends.slice(0, 6) : [];
    trendChart.innerHTML = '';
    if (trends.length === 0) {
      trendChart.innerHTML = '<div class="empty-state"><p>No session attendance records yet.</p></div>';
    } else {
      trends.forEach((tr) => {
        const fillClass = tr.attendanceRate >= 75 ? '' : 'amber';
        const row = document.createElement('div');
        row.className = 'analytics-bar-row';
        row.innerHTML = `
          <div class="analytics-bar-header">
            <span class="analytics-bar-label">${escapeHtml(tr.course_code)} — ${escapeHtml(tr.title)}</span>
            <span class="analytics-bar-meta">${tr.attendanceRate}% (${tr.present}P / ${tr.late}L / ${tr.absent}A)</span>
          </div>
          <div class="analytics-bar-track">
            <div class="analytics-bar-fill ${fillClass}" style="width:${Math.min(100, Math.max(0, tr.attendanceRate))}%;"></div>
          </div>
        `;
        trendChart.appendChild(row);
      });
    }
  }
}

function renderTeacherCoursesGrid(courses) {
  const container = document.getElementById('teacher-courses-grid');
  if (!container) return;
  container.innerHTML = '';

  if (!Array.isArray(courses) || courses.length === 0) {
    container.innerHTML = '<div class="empty-state"><p>No courses configured yet. Click "+ Add Course" to create one.</p></div>';
    return;
  }

  courses.forEach((c) => {
    const card = document.createElement('div');
    card.className = 'course-card';
    card.innerHTML = `
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-bottom:0.35rem;">
          <span style="font-family:var(--font-mono);font-size:0.78rem;font-weight:700;color:var(--primary-light);">${escapeHtml(c.code)}</span>
          <span class="badge badge-neutral" style="font-size:0.68rem;">${escapeHtml(c.semester || 'Semester 6')}</span>
        </div>
        <h4 style="color:white;font-size:0.95rem;margin-bottom:0.25rem;">${escapeHtml(c.title)}</h4>
        <p style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(c.teacher_name || 'Department Faculty')}</p>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;padding-top:0.65rem;border-top:1px solid var(--border-subtle);font-size:0.76rem;color:var(--text-muted);" class="tabular-nums">
        <span><strong>${c.enrolled_count}</strong> Students · <strong>${c.sessions_count}</strong> Sessions</span>
        <div style="display:flex;gap:0.4rem;">
          <button type="button" class="btn btn-outline btn-xs" data-course-students="${c.id}">Roster</button>
          <button type="button" class="btn btn-secondary btn-xs" data-edit-course="${c.id}">Edit</button>
        </div>
      </div>
    `;
    card.querySelector('[data-course-students]')?.addEventListener('click', () => openCourseStudentsModal(c));
    card.querySelector('[data-edit-course]')?.addEventListener('click', () => openEditCourseModal(c));
    container.appendChild(card);
  });
}

function renderSyllabusTracker(role, syllabus) {
  const isTeacher = role === 'teacher';
  const badgeEl = document.getElementById(isTeacher ? 'teacher-syllabus-progress-badge' : 'student-syllabus-progress-badge');
  const barEl = document.getElementById(isTeacher ? 'teacher-syllabus-progress-bar' : 'student-syllabus-progress-bar');
  const listEl = document.getElementById(isTeacher ? 'teacher-syllabus-list' : 'student-syllabus-list');

  const pct = syllabus?.progressPercent ?? 0;
  const items = Array.isArray(syllabus?.items) ? syllabus.items : [];

  if (badgeEl) badgeEl.textContent = `${pct}% Completed (${syllabus?.completedCount ?? 0}/${syllabus?.totalCount ?? items.length})`;
  if (barEl) barEl.style.width = `${Math.min(100, Math.max(0, pct))}%`;

  if (!listEl) return;
  listEl.innerHTML = '';

  if (items.length === 0) {
    listEl.innerHTML = '<div class="empty-state"><p>No GSS302 syllabus mappings available.</p></div>';
    return;
  }

  items.forEach((item) => {
    const row = document.createElement('div');
    row.className = `syllabus-item ${item.is_completed ? 'completed' : ''}`;

    const actionHtml = isTeacher
      ? `<button type="button" class="btn btn-xs ${item.is_completed ? 'btn-secondary' : 'btn-emerald'}" data-toggle-syllabus="${item.id}" data-next-state="${!item.is_completed}">${
          item.is_completed ? 'Mark In Progress' : 'Mark Completed'
        }</button>`
      : `<span class="badge ${item.is_completed ? 'badge-present' : 'badge-late'}">${item.is_completed ? 'Completed' : 'In Progress'}</span>`;

    row.innerHTML = `
      <div style="flex:1;min-width:240px;">
        <div style="display:flex;align-items:center;gap:0.6rem;flex-wrap:wrap;margin-bottom:0.3rem;">
          <span style="font-family:var(--font-mono);font-size:0.74rem;font-weight:700;color:var(--primary-light);">Module 0${item.module_number} · ${escapeHtml(item.unit_name)}</span>
          ${
            isTeacher
              ? `<span class="badge ${item.is_completed ? 'badge-present' : 'badge-late'}" style="font-size:0.68rem;">${
                  item.is_completed ? 'Completed' : 'In Progress'
                }</span>`
              : ''
          }
        </div>
        <h4 style="color:white;font-size:0.95rem;margin-bottom:0.25rem;">${escapeHtml(item.module_title)}</h4>
        <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:0.35rem;">${escapeHtml(item.topic)}</p>
        <p style="font-size:0.75rem;color:var(--text-dim);">Outcome: ${escapeHtml(item.learning_outcome || '')}</p>
      </div>
      <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
        ${item.module_route ? `<a href="${escapeHtml(item.module_route)}" class="btn btn-outline btn-xs">Open Module</a>` : ''}
        ${actionHtml}
      </div>
    `;

    const toggleBtn = row.querySelector('[data-toggle-syllabus]');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', async () => {
        const topicId = toggleBtn.getAttribute('data-toggle-syllabus');
        const nextState = toggleBtn.getAttribute('data-next-state') === 'true';
        toggleBtn.disabled = true;
        const res = await apiFetch(`/syllabus/${topicId}`, {
          method: 'PATCH',
          body: JSON.stringify({ is_completed: nextState }),
        });
        toggleBtn.disabled = false;
        if (res.success) {
          showToast(res.message || 'Syllabus progress updated.', 'success');
          await loadDashboardData();
        } else {
          showToast(res.error || 'Failed to update syllabus item', 'error');
        }
      });
    }

    listEl.appendChild(row);
  });
}

function renderTeacherRosterTable(roster) {
  const tbody = document.getElementById('risk-students-tbody');
  if (!tbody) return;
  tbody.innerHTML = '';

  const list = Array.isArray(roster) ? roster : [];
  const rows = activeRosterFilter === 'risk' ? list.filter((s) => s.isAtRisk) : list;

  if (rows.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.25rem;">All enrolled students currently satisfy the mandatory 75% attendance requirement.</td></tr>';
    return;
  }

  rows.forEach((st) => {
    const tr = document.createElement('tr');
    const badgeClass = st.isAtRisk ? 'badge-absent' : 'badge-present';
    const badgeLabel = `${st.attendancePercentage}% ${st.isAtRisk ? 'At-Risk' : 'Compliant'}`;
    tr.innerHTML = `
      <td style="font-weight:600;color:white;">${escapeHtml(st.name)}</td>
      <td style="font-family:var(--font-mono);font-size:0.78rem;color:var(--primary-light);">${escapeHtml(st.roll_no || '—')}</td>
      <td style="font-family:var(--font-mono);color:var(--text-muted);">${escapeHtml(st.email)}</td>
      <td class="tabular-nums">${st.attended} / ${st.totalSessions}</td>
      <td class="tabular-nums" style="color:var(--text-muted);">${st.pollVotes} polls · ${st.doubtsAsked} doubts</td>
      <td><span class="badge ${badgeClass}">${badgeLabel}</span></td>
    `;
    tbody.appendChild(tr);
  });
}

// =========================================================================
// STUDENT DASHBOARD RENDERING
// =========================================================================
function renderStudentDashboard(sessions, insights) {
  const stats = insights.attendance || { percentage: 0, presentCount: 0, totalSessions: 0, lateCount: 0 };
  const pct = stats.percentage ?? 0;

  const attRateEl = document.getElementById('student-attendance-rate');
  const attProgressEl = document.getElementById('student-attendance-progress');
  if (attRateEl) {
    attRateEl.textContent = `${pct}%`;
    attRateEl.className = pct < 75 ? 'metric-value rose' : 'metric-value emerald';
  }
  if (attProgressEl) {
    attProgressEl.style.width = `${Math.min(100, Math.max(0, pct))}%`;
    attProgressEl.className =
      pct < 75 ? 'attendance-progress-fill rose' : 'attendance-progress-fill emerald';
  }

  const attendedEl = document.getElementById('student-attended-count');
  if (attendedEl) attendedEl.textContent = `${stats.presentCount ?? 0} / ${stats.totalSessions ?? 0}`;

  const lateSubEl = document.getElementById('student-late-subtext');
  if (lateSubEl) {
    lateSubEl.textContent = `${stats.lateCount ?? 0} late arrival${stats.lateCount === 1 ? '' : 's'} (80% weight)`;
  }

  const engScoreEl = document.getElementById('student-engagement-score');
  if (engScoreEl) engScoreEl.textContent = `${insights.personalEngagementScore ?? 0}%`;

  const pollSubEl = document.getElementById('student-poll-participation-subtext');
  if (pollSubEl) {
    pollSubEl.textContent = `${insights.myPollVotesCount ?? 0} of ${insights.availablePollsCount ?? 0} polls answered (${insights.pollParticipationRate ?? 0}%)`;
  }

  const doubtsCountEl = document.getElementById('student-doubts-count');
  if (doubtsCountEl) {
    doubtsCountEl.textContent = `${insights.myResolvedDoubtsCount ?? 0} / ${insights.myDoubtsCount ?? 0}`;
  }

  const statusText = document.getElementById('student-compliance-status');
  if (statusText) {
    statusText.innerHTML =
      pct < 75
        ? '<span class="badge badge-absent">Below 75% Requirement</span>'
        : '<span class="badge badge-present">Attendance Compliant</span>';
  }

  // Live Lecture + Self Check-In Banner
  const activeLectureBanner = document.getElementById('student-active-lecture-banner');
  const activeSess = sessions.find((s) => s.status === 'active');
  if (activeLectureBanner) {
    if (activeSess) {
      activeLectureBanner.style.display = 'flex';
      const titleEl = document.getElementById('active-lecture-title');
      if (titleEl) titleEl.textContent = `[${activeSess.course_code}] ${activeSess.title}`;

      const noteEl = document.getElementById('active-lecture-checkin-note');
      const checkInBtn = document.getElementById('active-lecture-checkin-btn');
      const checkedBadge = document.getElementById('active-lecture-checked-badge');
      const pollLink = document.getElementById('active-lecture-poll-link');
      const quizLink = document.getElementById('active-lecture-quiz-link');
      const doubtLink = document.getElementById('active-lecture-doubt-link');

      if (pollLink) pollLink.href = `/polls.html?session=${activeSess.id}`;
      if (quizLink) quizLink.href = `/quizzes.html?session=${activeSess.id}`;
      if (doubtLink) doubtLink.href = `/doubts.html?session=${activeSess.id}`;

      if (activeSess.my_attendance_status) {
        if (checkInBtn) checkInBtn.style.display = 'none';
        if (checkedBadge) {
          checkedBadge.style.display = 'inline-flex';
          checkedBadge.textContent = `Attendance: ${activeSess.my_attendance_status.toUpperCase()}`;
        }
        if (noteEl) noteEl.textContent = 'Your attendance has been recorded for this live session.';
      } else if (activeSess.attendance_open) {
        if (checkedBadge) checkedBadge.style.display = 'none';
        if (checkInBtn) {
          checkInBtn.style.display = 'inline-flex';
          checkInBtn.onclick = async () => {
            checkInBtn.disabled = true;
            checkInBtn.textContent = 'Checking In...';
            const res = await apiFetch(`/attendance/session/${activeSess.id}/checkin`, { method: 'POST' });
            checkInBtn.disabled = false;
            checkInBtn.textContent = 'Mark Present';
            if (res.success) {
              showToast(res.message || 'Checked in as Present!', 'success');
              await loadDashboardData();
            } else {
              showToast(res.error || 'Check-in failed', 'error');
            }
          };
        }
        if (noteEl) noteEl.textContent = 'Attendance check-in window is open — mark yourself present now.';
      } else {
        if (checkInBtn) checkInBtn.style.display = 'none';
        if (checkedBadge) checkedBadge.style.display = 'none';
        if (noteEl) noteEl.textContent = 'Self check-in is currently closed by faculty.';
      }
    } else {
      activeLectureBanner.style.display = 'none';
    }
  }

  // Enrolled Course Sessions List
  const container = document.getElementById('student-sessions-list');
  if (container) {
    container.innerHTML = '';
    if (sessions.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column:1 / -1;">
          <h4>No lecture sessions available</h4>
          <p>Enroll in a course below to view scheduled and live lectures.</p>
        </div>
      `;
    } else {
      sessions.forEach((sess) => {
        const card = document.createElement('div');
        card.className = 'session-row';
        card.style.marginBottom = '0';

        const statusBadgeClass =
          sess.status === 'active'
            ? 'badge-present'
            : sess.status === 'completed'
            ? 'badge-active'
            : 'badge-late';

        const canSelfCheckIn = sess.status === 'active' && sess.attendance_open && !sess.my_attendance_status;
        const myAttTag = sess.my_attendance_status
          ? `<span class="badge ${sess.my_attendance_status === 'absent' ? 'badge-absent' : 'badge-present'}" style="font-size:0.68rem;">${escapeHtml(sess.my_attendance_status)}</span>`
          : '';

        card.innerHTML = `
          <div class="session-meta-line">
            <span style="font-family:var(--font-mono);font-size:0.76rem;font-weight:700;color:var(--primary-light);">${escapeHtml(sess.course_code)}</span>
            <div style="display:flex;gap:0.4rem;align-items:center;">
              ${myAttTag}
              <span class="badge ${statusBadgeClass}">${escapeHtml(sess.status.charAt(0).toUpperCase() + sess.status.slice(1))}</span>
            </div>
          </div>
          <h4 style="font-size:0.95rem;color:white;margin-bottom:0.35rem;">${escapeHtml(sess.title)}</h4>
          <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:0.85rem;">Faculty: ${escapeHtml(sess.teacher_name || 'Department Faculty')}</p>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
            ${canSelfCheckIn ? `<button type="button" class="btn btn-emerald btn-xs" data-student-checkin="${sess.id}">Mark Present</button>` : ''}
            <a href="/polls.html?session=${sess.id}" class="btn btn-outline btn-xs">Polls</a>
            <a href="/quizzes.html?session=${sess.id}" class="btn btn-outline btn-xs">Quizzes</a>
            <a href="/doubts.html?session=${sess.id}" class="btn btn-secondary btn-xs">Ask Doubt</a>
          </div>
        `;

        const ciBtn = card.querySelector('[data-student-checkin]');
        if (ciBtn) {
          ciBtn.addEventListener('click', async () => {
            ciBtn.disabled = true;
            const res = await apiFetch(`/attendance/session/${sess.id}/checkin`, { method: 'POST' });
            ciBtn.disabled = false;
            if (res.success) {
              showToast(res.message || 'Checked in successfully!', 'success');
              await loadDashboardData();
            } else {
              showToast(res.error || 'Unable to check in', 'error');
            }
          });
        }

        container.appendChild(card);
      });
    }
  }

  // Courses & Self-Enrollment Grid
  const coursesGrid = document.getElementById('student-courses-grid');
  if (coursesGrid) {
    const enrolled = Array.isArray(insights.enrolledCourses) ? insights.enrolledCourses : [];
    const available = Array.isArray(insights.availableCourses) ? insights.availableCourses : [];
    const allCourses = [...enrolled, ...available];
    coursesGrid.innerHTML = '';

    if (allCourses.length === 0) {
      coursesGrid.innerHTML = '<div class="empty-state"><p>No department courses available yet.</p></div>';
    } else {
      allCourses.forEach((c) => {
        const card = document.createElement('div');
        card.className = 'course-card';
        card.innerHTML = `
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-bottom:0.35rem;">
              <span style="font-family:var(--font-mono);font-size:0.78rem;font-weight:700;color:var(--primary-light);">${escapeHtml(c.code)}</span>
              ${
                c.is_enrolled
                  ? '<span class="badge badge-present" style="font-size:0.68rem;">Enrolled</span>'
                  : '<span class="badge badge-neutral" style="font-size:0.68rem;">Available</span>'
              }
            </div>
            <h4 style="color:white;font-size:0.95rem;margin-bottom:0.25rem;">${escapeHtml(c.title)}</h4>
            <p style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(c.teacher_name || 'Faculty')} · ${escapeHtml(c.semester || '')}</p>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;padding-top:0.65rem;border-top:1px solid var(--border-subtle);">
            <span style="font-size:0.76rem;color:var(--text-dim);">${c.sessions_count} session${c.sessions_count === 1 ? '' : 's'}</span>
            ${
              c.is_enrolled
                ? '<span style="font-size:0.75rem;color:#34d399;font-weight:600;">Active Access</span>'
                : `<button type="button" class="btn btn-primary btn-xs" data-enroll-course="${c.id}">Enroll Now</button>`
            }
          </div>
        `;

        const enrollBtn = card.querySelector('[data-enroll-course]');
        if (enrollBtn) {
          enrollBtn.addEventListener('click', async () => {
            enrollBtn.disabled = true;
            enrollBtn.textContent = 'Enrolling...';
            const res = await apiFetch(`/courses/${c.id}/enroll`, { method: 'POST' });
            enrollBtn.disabled = false;
            if (res.success) {
              showToast(res.message || `Enrolled in ${c.code}!`, 'success');
              await loadDashboardData();
            } else {
              enrollBtn.textContent = 'Enroll Now';
              showToast(res.error || 'Enrollment failed', 'error');
            }
          });
        }

        coursesGrid.appendChild(card);
      });
    }
  }

  // Personal Poll Participation History
  const pollHistEl = document.getElementById('student-poll-history');
  if (pollHistEl) {
    const history = Array.isArray(insights.pollHistory) ? insights.pollHistory : [];
    pollHistEl.innerHTML = '';
    if (history.length === 0) {
      pollHistEl.innerHTML = '<div class="empty-state"><p>You have not voted in any lecture polls yet.</p></div>';
    } else {
      history.slice(0, 6).forEach((item) => {
        const div = document.createElement('div');
        div.className = 'mini-list-item';
        div.innerHTML = `
          <div style="display:flex;justify-content:space-between;gap:0.5rem;margin-bottom:0.25rem;">
            <span style="font-family:var(--font-mono);font-size:0.74rem;color:var(--primary-light);font-weight:700;">${escapeHtml(item.course_code || 'POLL')}</span>
            <span class="doubt-time">${escapeHtml(formatDateTime(item.voted_at))}</span>
          </div>
          <p style="color:white;font-size:0.86rem;font-weight:600;margin-bottom:0.35rem;">${escapeHtml(item.question)}</p>
          <span class="badge badge-active" style="font-size:0.72rem;">Selected: ${escapeHtml(item.choice)}</span>
        `;
        pollHistEl.appendChild(div);
      });
    }
  }

  // Personal Doubts & Faculty Replies
  const doubtsHistEl = document.getElementById('student-doubts-history');
  if (doubtsHistEl) {
    const myDoubts = Array.isArray(insights.myDoubts) ? insights.myDoubts : [];
    doubtsHistEl.innerHTML = '';
    if (myDoubts.length === 0) {
      doubtsHistEl.innerHTML = '<div class="empty-state"><p>You have not asked any questions yet. Use the Doubts Hub to ask faculty.</p></div>';
    } else {
      myDoubts.slice(0, 6).forEach((d) => {
        const div = document.createElement('div');
        div.className = 'mini-list-item';
        div.innerHTML = `
          <div style="display:flex;justify-content:space-between;gap:0.5rem;margin-bottom:0.25rem;flex-wrap:wrap;">
            <span style="font-family:var(--font-mono);font-size:0.74rem;color:var(--primary-light);font-weight:700;">${escapeHtml(d.course_code || 'LECTURE')}</span>
            <span class="badge ${d.is_resolved ? 'badge-present' : 'badge-late'}" style="font-size:0.68rem;">${d.is_resolved ? 'Resolved' : 'Pending'}</span>
          </div>
          <p style="color:white;font-size:0.86rem;margin-bottom:0.35rem;">${escapeHtml(d.question)}</p>
          ${
            d.answer
              ? `<p style="font-size:0.78rem;color:#c7d2fe;background:rgba(79,70,229,0.12);padding:0.5rem 0.7rem;border-radius:6px;"><strong>Faculty:</strong> ${escapeHtml(d.answer)}</p>`
              : '<p style="font-size:0.75rem;color:var(--text-dim);">Awaiting faculty response...</p>'
          }
        `;
        doubtsHistEl.appendChild(div);
      });
    }
  }

  // Student Quiz Performance History
  const quizAvgBadge = document.getElementById('student-quiz-avg-badge');
  if (quizAvgBadge) {
    quizAvgBadge.textContent = `Avg: ${insights.avgMyQuizScorePercent ?? 0}% (${insights.myQuizAttemptsCount ?? 0} attempted)`;
  }
  const quizHistEl = document.getElementById('student-quiz-history');
  if (quizHistEl) {
    const qHist = Array.isArray(insights.quizHistory) ? insights.quizHistory : [];
    quizHistEl.innerHTML = '';
    if (qHist.length === 0) {
      quizHistEl.innerHTML =
        '<div class="empty-state"><p>You have not completed any classroom quizzes yet. Open the Quizzes module to attempt active assessments.</p></div>';
    } else {
      qHist.slice(0, 6).forEach((item) => {
        const div = document.createElement('div');
        div.className = 'mini-list-item';
        const badgeCls = item.percentage >= 75 ? 'badge-present' : item.percentage >= 50 ? 'badge-late' : 'badge-absent';
        div.innerHTML = `
          <div style="display:flex;justify-content:space-between;gap:0.5rem;align-items:center;flex-wrap:wrap;">
            <div>
              <span style="font-family:var(--font-mono);font-size:0.74rem;color:var(--primary-light);font-weight:700;">${escapeHtml(item.course_code || 'QUIZ')}</span>
              <p style="color:white;font-size:0.88rem;font-weight:600;margin-top:0.15rem;">${escapeHtml(item.title)}</p>
              <span class="doubt-time">Submitted ${escapeHtml(formatDateTime(item.submitted_at))}</span>
            </div>
            <div style="display:flex;align-items:center;gap:0.5rem;">
              <span class="tabular-nums" style="color:white;font-weight:700;font-size:0.86rem;">${item.score} / ${item.total_points}</span>
              <span class="badge ${badgeCls}">${item.percentage}%</span>
            </div>
          </div>
        `;
        quizHistEl.appendChild(div);
      });
    }
  }

  // GSS302 Syllabus Progress
  renderSyllabusTracker('student', insights.syllabus);
}
