/**
 * ClassPulse — Attendance Controller (Vanilla JS)
 * Course: GSS302 Web Development Fundamentals (Tables, Event Listeners, Calculations)
 */

document.addEventListener('DOMContentLoaded', async () => {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  const isTeacher = user.role === 'teacher';
  const sessionSelect = document.getElementById('session-select');
  const rosterTbody = document.getElementById('attendance-roster-tbody');
  const studentTimeline = document.getElementById('student-attendance-timeline');

  const overviewLink = document.getElementById('overview-link');
  if (overviewLink) {
    overviewLink.href = isTeacher ? '/teacher-dashboard.html' : '/student-dashboard.html';
  }

  // Load Sessions into dropdown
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

    // Check URL query param for default session
    const urlParams = new URLSearchParams(window.location.search);
    const paramSessId = urlParams.get('session');
    if (paramSessId) {
      sessionSelect.value = paramSessId;
    }

    sessionSelect.addEventListener('change', () => {
      if (isTeacher) loadSessionRoster(sessionSelect.value);
    });
  }

  if (isTeacher) {
    if (sessions.length > 0) {
      const initialId = sessionSelect ? sessionSelect.value : sessions[0].id;
      loadSessionRoster(initialId);
    }

    // "Mark All Present" Action
    const markAllBtn = document.getElementById('mark-all-present-btn');
    if (markAllBtn) {
      markAllBtn.addEventListener('click', async () => {
        const sessionId = sessionSelect.value;
        const rows = document.querySelectorAll('#attendance-roster-tbody tr');
        const updates = [];
        rows.forEach((r) => {
          const studentId = parseInt(r.getAttribute('data-student-id'), 10);
          if (studentId) updates.push({ studentId, status: 'present' });
        });

        const res = await apiFetch(`/attendance/session/${sessionId}/batch`, {
          method: 'POST',
          body: JSON.stringify({ updates }),
        });

        if (res.success) {
          showToast('Cohort attendance updated to Present!', 'success');
          loadSessionRoster(sessionId);
        } else {
          showToast(res.error || 'Batch update failed', 'error');
        }
      });
    }

    // Search Filter
    const searchInput = document.getElementById('search-roster');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase();
        document.querySelectorAll('#attendance-roster-tbody tr').forEach((row) => {
          const text = row.textContent.toLowerCase();
          row.style.display = text.includes(query) ? '' : 'none';
        });
      });
    }
  } else {
    // Student Attendance View
    loadStudentPersonalAttendance();
  }
});

async function loadSessionRoster(sessionId) {
  const tbody = document.getElementById('attendance-roster-tbody');
  if (!tbody) return;

  tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:1rem;">Loading student roster...</td></tr>';

  const res = await apiFetch(`/attendance/session/${sessionId}`);
  if (!res.success) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#fb7185;padding:1rem;">${res.error || 'Failed to load roster'}</td></tr>`;
    return;
  }

  // Update Summary Counters
  const summary = res.summary || {};
  const rateEl = document.getElementById('roster-attendance-rate');
  if (rateEl) rateEl.textContent = `${summary.attendanceRate || 0}%`;

  const presentEl = document.getElementById('roster-present-count');
  if (presentEl) presentEl.textContent = summary.presentCount || '0';

  const lateEl = document.getElementById('roster-late-count');
  if (lateEl) lateEl.textContent = summary.lateCount || '0';

  const absentEl = document.getElementById('roster-absent-count');
  if (absentEl) absentEl.textContent = summary.absentCount || '0';

  const roster = res.roster || [];
  tbody.innerHTML = '';

  if (roster.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1rem;">No enrolled students found.</td></tr>';
    return;
  }

  roster.forEach((s) => {
    const tr = document.createElement('tr');
    tr.setAttribute('data-student-id', s.student_id);

    const statusBadge =
      s.status === 'present'
        ? '<span class="badge badge-present">Present</span>'
        : s.status === 'late'
        ? '<span class="badge badge-late">Late</span>'
        : s.status === 'absent'
        ? '<span class="badge badge-absent">Absent</span>'
        : '<span class="badge" style="background:#334155;color:#94a3b8;">Unmarked</span>';

    tr.innerHTML = `
      <td style="font-weight:600;color:white;">${escapeHtml(s.name)}</td>
      <td style="font-family:var(--font-mono);color:var(--text-muted);">${escapeHtml(s.email)}</td>
      <td>${statusBadge}</td>
      <td style="font-size:0.75rem;color:var(--text-dim);">${s.marked_at ? new Date(s.marked_at).toLocaleTimeString() : '—'}</td>
      <td style="text-align:right;">
        <button class="btn btn-sm ${s.status === 'present' ? 'btn-primary' : 'btn-secondary'}" data-action="mark" data-status="present">Present</button>
        <button class="btn btn-sm ${s.status === 'late' ? 'btn-primary' : 'btn-secondary'}" data-action="mark" data-status="late" style="margin-left:4px;">Late</button>
        <button class="btn btn-sm ${s.status === 'absent' ? 'btn-danger' : 'btn-secondary'}" data-action="mark" data-status="absent" style="margin-left:4px;">Absent</button>
      </td>
    `;

    // Attach mark action event listeners
    tr.querySelectorAll('button[data-action="mark"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const newStatus = btn.getAttribute('data-status');
        const markRes = await apiFetch(`/attendance/session/${sessionId}`, {
          method: 'POST',
          body: JSON.stringify({ studentId: s.student_id, status: newStatus }),
        });
        if (markRes.success) {
          showToast(`Marked ${s.name} as ${newStatus}`, 'success');
          loadSessionRoster(sessionId);
        } else {
          showToast(markRes.error || 'Failed to record status', 'error');
        }
      });
    });

    tbody.appendChild(tr);
  });
}

async function loadStudentPersonalAttendance() {
  const container = document.getElementById('student-attendance-timeline');
  if (!container) return;

  const res = await apiFetch('/attendance/student');
  const stats = res.stats || {};

  const rateEl = document.getElementById('student-personal-rate');
  const standingProgress = document.getElementById('student-standing-progress');
  const pct = stats.percentage || 0;
  if (rateEl) {
    rateEl.textContent = `${pct}%`;
    rateEl.style.color = pct < 75 ? '#fb7185' : '#34d399';
  }
  if (standingProgress) {
    standingProgress.style.width = `${Math.min(100, Math.max(0, pct))}%`;
    standingProgress.className = pct < 75 ? 'attendance-progress-fill rose' : 'attendance-progress-fill emerald';
  }

  const attendedEl = document.getElementById('student-personal-attended');
  if (attendedEl) attendedEl.textContent = `${stats.presentCount || 0} / ${stats.totalSessions || 0}`;

  const lateEl = document.getElementById('student-personal-late');
  if (lateEl) lateEl.textContent = stats.lateCount || '0';

  const tbody = document.getElementById('student-history-tbody');
  if (tbody && stats.sessionHistory) {
    tbody.innerHTML = '';
    if (stats.sessionHistory.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:1rem;">No attendance logs recorded yet.</td></tr>';
      return;
    }

    stats.sessionHistory.forEach((rec) => {
      const tr = document.createElement('tr');
      const badge =
        rec.status === 'present'
          ? '<span class="badge badge-present">Present</span>'
          : rec.status === 'late'
          ? '<span class="badge badge-late">Late</span>'
          : '<span class="badge badge-absent">Absent</span>';

      tr.innerHTML = `
        <td style="font-family:var(--font-mono);font-weight:700;color:var(--primary-light);">${escapeHtml(rec.course_code)}</td>
        <td style="color:white;font-weight:500;">${escapeHtml(rec.title)}</td>
        <td style="color:var(--text-muted);">${new Date(rec.date).toLocaleDateString()}</td>
        <td style="text-align:right;">${badge}</td>
      `;
      tbody.appendChild(tr);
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
