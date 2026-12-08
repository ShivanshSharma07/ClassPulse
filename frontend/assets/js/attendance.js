/**
 * ClassPulse — Attendance Controller (Vanilla ES6+)
 * Supports Faculty check-in window toggle, single/batch marking, audit trail,
 * Student self-check-in, and real-time Socket.IO synchronization.
 */

let currentSessionId = null;
let currentAttendanceOpen = false;
let attendanceSocket = null;

document.addEventListener('DOMContentLoaded', async () => {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = '/login.html';
    return;
  }

  const isTeacher = user.role === 'teacher';
  const teacherSection = document.getElementById('teacher-attendance-section');
  const studentSection = document.getElementById('student-attendance-section');
  const sessionSelect = document.getElementById('session-select');

  if (teacherSection) teacherSection.style.display = isTeacher ? 'block' : 'none';
  if (studentSection) studentSection.style.display = isTeacher ? 'none' : 'block';

  const overviewLink = document.getElementById('overview-link');
  if (overviewLink) {
    overviewLink.href = isTeacher ? '/teacher-dashboard.html' : '/student-dashboard.html';
  }

  if (isTeacher) {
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
          currentSessionId = sessionSelect.value;
          if (attendanceSocket) attendanceSocket.joinSession(currentSessionId);
          loadSessionRoster(currentSessionId);
        }
      });
    }

    if (sessions.length > 0) {
      currentSessionId = sessionSelect ? sessionSelect.value : sessions[0].id;
      await loadSessionRoster(currentSessionId);
    } else {
      const tbody = document.getElementById('attendance-roster-tbody');
      if (tbody) {
        tbody.innerHTML =
          '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.5rem;">Schedule a classroom session first to record attendance.</td></tr>';
      }
    }

    // Real-time Socket.IO sync for Faculty Attendance Roster
    attendanceSocket = connectRealtime(currentSessionId, {
      'attendance:updated': (payload) => {
        if (!payload || !currentSessionId || String(payload.sessionId) === String(currentSessionId)) {
          loadSessionRoster(currentSessionId, true);
          if (payload && payload.source === 'student_checkin' && payload.studentName) {
            showToast(`${payload.studentName} checked in as Present.`, 'info');
          }
        }
      },
      'attendance:window': (payload) => {
        if (!payload || !currentSessionId || String(payload.sessionId) === String(currentSessionId)) {
          loadSessionRoster(currentSessionId, true);
        }
      },
    });

    // Open / Close Student Self Check-In Window Toggle
    const toggleWindowBtn = document.getElementById('toggle-checkin-window-btn');
    if (toggleWindowBtn) {
      toggleWindowBtn.addEventListener('click', async () => {
        const sessionId = sessionSelect ? sessionSelect.value : '';
        if (!sessionId) {
          showToast('Please select a session first.', 'error');
          return;
        }
        const nextOpen = !currentAttendanceOpen;
        toggleWindowBtn.disabled = true;
        const res = await apiFetch(`/sessions/${sessionId}/attendance-window`, {
          method: 'PATCH',
          body: JSON.stringify({ is_open: nextOpen }),
        });
        toggleWindowBtn.disabled = false;
        if (res.success) {
          showToast(res.message || 'Check-in window updated.', 'success');
          await loadSessionRoster(sessionId);
        } else {
          showToast(res.error || 'Failed to update check-in window', 'error');
        }
      });
    }

    // "Mark All Present" Batch Action
    const markAllBtn = document.getElementById('mark-all-present-btn');
    if (markAllBtn) {
      markAllBtn.addEventListener('click', async () => {
        const sessionId = sessionSelect ? sessionSelect.value : '';
        if (!sessionId) {
          showToast('Please select a session first.', 'error');
          return;
        }

        const rows = document.querySelectorAll('#attendance-roster-tbody tr[data-student-id]');
        const updates = [];
        rows.forEach((r) => {
          const studentId = parseInt(r.getAttribute('data-student-id'), 10);
          if (studentId) updates.push({ studentId, status: 'present' });
        });

        if (updates.length === 0) {
          showToast('No students available to update.', 'error');
          return;
        }

        const originalText = markAllBtn.textContent;
        markAllBtn.disabled = true;
        markAllBtn.textContent = 'Updating...';

        const res = await apiFetch(`/attendance/session/${sessionId}/batch`, {
          method: 'POST',
          body: JSON.stringify({ updates }),
        });

        markAllBtn.disabled = false;
        markAllBtn.textContent = originalText;

        if (res.success) {
          showToast(`Marked ${updates.length} students as Present.`, 'success');
          await loadSessionRoster(sessionId);
        } else {
          showToast(res.error || 'Batch update failed', 'error');
        }
      });
    }

    // "Mark Unmarked Absent" Batch Action
    const markUnmarkedBtn = document.getElementById('mark-unmarked-absent-btn');
    if (markUnmarkedBtn) {
      markUnmarkedBtn.addEventListener('click', async () => {
        const sessionId = sessionSelect ? sessionSelect.value : '';
        if (!sessionId) return;

        const rows = document.querySelectorAll('#attendance-roster-tbody tr[data-student-id][data-current-status="unmarked"]');
        const updates = [];
        rows.forEach((r) => {
          const studentId = parseInt(r.getAttribute('data-student-id'), 10);
          if (studentId) updates.push({ studentId, status: 'absent' });
        });

        if (updates.length === 0) {
          showToast('All students already have an attendance status recorded.', 'info');
          return;
        }

        markUnmarkedBtn.disabled = true;
        const res = await apiFetch(`/attendance/session/${sessionId}/batch`, {
          method: 'POST',
          body: JSON.stringify({ updates }),
        });
        markUnmarkedBtn.disabled = false;

        if (res.success) {
          showToast(`Marked ${updates.length} unmarked student(s) as Absent.`, 'success');
          await loadSessionRoster(sessionId);
        } else {
          showToast(res.error || 'Batch update failed', 'error');
        }
      });
    }

    // Live Search Filter
    const searchInput = document.getElementById('search-roster');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const query = e.target.value.trim().toLowerCase();
        const rows = document.querySelectorAll('#attendance-roster-tbody tr[data-student-id]');
        let visibleCount = 0;

        rows.forEach((row) => {
          const matches = row.textContent.toLowerCase().includes(query);
          row.style.display = matches ? '' : 'none';
          if (matches) visibleCount += 1;
        });

        let emptyRow = document.getElementById('roster-search-empty-row');
        if (visibleCount === 0 && rows.length > 0) {
          if (!emptyRow) {
            emptyRow = document.createElement('tr');
            emptyRow.id = 'roster-search-empty-row';
            emptyRow.innerHTML =
              '<td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.25rem;">No students match your search query.</td>';
            document.getElementById('attendance-roster-tbody').appendChild(emptyRow);
          }
        } else if (emptyRow) {
          emptyRow.remove();
        }
      });
    }
  } else {
    await loadStudentPersonalAttendance();
    attendanceSocket = connectRealtime(null, {
      'attendance:updated': () => loadStudentPersonalAttendance(),
      'attendance:window': () => loadStudentPersonalAttendance(),
      'session:updated': () => loadStudentPersonalAttendance(),
    });
  }
});

async function loadSessionRoster(sessionId, silent = false) {
  const tbody = document.getElementById('attendance-roster-tbody');
  if (!tbody) return;

  if (!silent) {
    tbody.innerHTML =
      '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.5rem;">Loading student roster...</td></tr>';
  }

  const [res, auditRes] = await Promise.all([
    apiFetch(`/attendance/session/${sessionId}`),
    apiFetch(`/attendance/session/${sessionId}/audit`),
  ]);

  if (!res.success) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#fb7185;padding:1.5rem;">${escapeHtml(
      res.error || 'Failed to load roster'
    )}</td></tr>`;
    return;
  }

  // Update Check-In Window Controls
  currentAttendanceOpen = Boolean(res.attendanceOpen);
  const windowBadge = document.getElementById('checkin-window-badge');
  const toggleBtn = document.getElementById('toggle-checkin-window-btn');
  if (windowBadge) {
    windowBadge.className = currentAttendanceOpen ? 'badge badge-present' : 'badge badge-neutral';
    windowBadge.textContent = currentAttendanceOpen ? 'Check-In Open' : 'Check-In Closed';
  }
  if (toggleBtn) {
    toggleBtn.className = currentAttendanceOpen ? 'btn btn-secondary btn-sm' : 'btn btn-emerald btn-sm';
    toggleBtn.textContent = currentAttendanceOpen ? 'Close Check-In' : 'Open Check-In';
  }

  const summary = res.summary || {};
  const rateEl = document.getElementById('roster-attendance-rate');
  if (rateEl) rateEl.textContent = `${summary.attendanceRate ?? 0}%`;

  const presentEl = document.getElementById('roster-present-count');
  if (presentEl) presentEl.textContent = String(summary.presentCount ?? 0);

  const lateEl = document.getElementById('roster-late-count');
  if (lateEl) lateEl.textContent = String(summary.lateCount ?? 0);

  const absentEl = document.getElementById('roster-absent-count');
  if (absentEl) absentEl.textContent = String(summary.absentCount ?? 0);

  const roster = res.roster || [];
  tbody.innerHTML = '';

  if (roster.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.5rem;">No enrolled students found.</td></tr>';
  } else {
    roster.forEach((s) => {
      const tr = document.createElement('tr');
      tr.setAttribute('data-student-id', s.student_id);
      tr.setAttribute('data-current-status', s.status);

      const statusBadge =
        s.status === 'present'
          ? '<span class="badge badge-present">Present</span>'
          : s.status === 'late'
          ? '<span class="badge badge-late">Late</span>'
          : s.status === 'absent'
          ? '<span class="badge badge-absent">Absent</span>'
          : '<span class="badge badge-neutral">Unmarked</span>';

      tr.innerHTML = `
        <td style="font-weight:600;color:white;">${escapeHtml(s.name)}</td>
        <td style="font-family:var(--font-mono);font-size:0.78rem;color:var(--primary-light);">${escapeHtml(s.roll_no || '—')}</td>
        <td style="font-family:var(--font-mono);color:var(--text-muted);">${escapeHtml(s.email)}</td>
        <td>${statusBadge}</td>
        <td class="tabular-nums" style="font-size:0.78rem;color:var(--text-dim);">${
          s.marked_at ? escapeHtml(new Date(s.marked_at).toLocaleTimeString()) : '—'
        }</td>
        <td style="text-align:right;white-space:nowrap;">
          <button type="button" class="btn btn-xs ${
            s.status === 'present' ? 'btn-emerald' : 'btn-secondary'
          }" data-action="mark" data-status="present">Present</button>
          <button type="button" class="btn btn-xs ${
            s.status === 'late' ? 'btn-primary' : 'btn-secondary'
          }" data-action="mark" data-status="late" style="margin-left:4px;">Late</button>
          <button type="button" class="btn btn-xs ${
            s.status === 'absent' ? 'btn-danger' : 'btn-secondary'
          }" data-action="mark" data-status="absent" style="margin-left:4px;">Absent</button>
        </td>
      `;

      tr.querySelectorAll('button[data-action="mark"]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const newStatus = btn.getAttribute('data-status');
          btn.disabled = true;
          const markRes = await apiFetch(`/attendance/session/${sessionId}`, {
            method: 'POST',
            body: JSON.stringify({
              studentId: s.student_id,
              status: newStatus,
              reason: s.status !== 'unmarked' && s.status !== newStatus ? `Faculty changed ${s.status} to ${newStatus}` : undefined,
            }),
          });
          btn.disabled = false;

          if (markRes.success) {
            showToast(`Marked ${s.name} as ${newStatus}.`, 'success');
            await loadSessionRoster(sessionId);
          } else {
            showToast(markRes.error || 'Failed to record status', 'error');
          }
        });
      });

      tbody.appendChild(tr);
    });
  }

  // Render Attendance Modification Audit Log
  renderAuditLogs(auditRes.logs || []);
}

function renderAuditLogs(logs) {
  const tbody = document.getElementById('attendance-audit-tbody');
  const countBadge = document.getElementById('audit-log-count');
  if (countBadge) {
    countBadge.textContent = `${logs.length} Modification${logs.length === 1 ? '' : 's'}`;
  }
  if (!tbody) return;
  tbody.innerHTML = '';

  if (logs.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1.25rem;">No attendance modifications recorded for this session yet.</td></tr>';
    return;
  }

  logs.forEach((log) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="font-weight:600;color:white;">${escapeHtml(log.student_name)}${
        log.student_roll_no ? ` <span style="font-family:var(--font-mono);font-size:0.75rem;color:var(--text-dim);">(${escapeHtml(log.student_roll_no)})</span>` : ''
      }</td>
      <td>
        <span class="badge badge-neutral" style="font-size:0.7rem;">${escapeHtml(log.previous_status || 'unmarked')}</span>
        <span style="margin:0 4px;color:var(--text-dim);">&rarr;</span>
        <span class="badge ${
          log.new_status === 'present' ? 'badge-present' : log.new_status === 'late' ? 'badge-late' : 'badge-absent'
        }" style="font-size:0.7rem;">${escapeHtml(log.new_status)}</span>
      </td>
      <td style="color:var(--text-muted);">${escapeHtml(log.changed_by_name || 'Faculty')}</td>
      <td style="color:var(--text-muted);font-size:0.82rem;">${escapeHtml(log.reason || 'Faculty update')}</td>
      <td style="text-align:right;font-size:0.78rem;color:var(--text-dim);" class="tabular-nums">${escapeHtml(
        formatDateTime(log.changed_at)
      )}</td>
    `;
    tbody.appendChild(tr);
  });
}

async function loadStudentPersonalAttendance() {
  const section = document.getElementById('student-attendance-section');
  const tbody = document.getElementById('student-history-tbody');
  if (!section) return;

  const [res, sessionsRes] = await Promise.all([
    apiFetch('/attendance/student'),
    apiFetch('/sessions'),
  ]);

  // Render active self-check-in banners for open sessions
  const checkinsContainer = document.getElementById('student-open-checkins-container');
  if (checkinsContainer) {
    checkinsContainer.innerHTML = '';
    const openSessions = (sessionsRes.sessions || []).filter(
      (s) => s.status === 'active' && s.attendance_open
    );

    openSessions.forEach((sess) => {
      const banner = document.createElement('div');
      banner.className = 'checkin-banner';
      const alreadyMarked = Boolean(sess.my_attendance_status);
      banner.innerHTML = `
        <div>
          <span style="font-size:0.72rem;font-weight:800;text-transform:uppercase;color:#34d399;display:block;">Attendance Check-In Open</span>
          <h3 style="color:white;font-size:1.05rem;margin-top:0.2rem;">[${escapeHtml(sess.course_code)}] ${escapeHtml(sess.title)}</h3>
          <p style="font-size:0.78rem;color:var(--text-muted);margin-top:0.2rem;">Faculty: ${escapeHtml(sess.teacher_name || 'Faculty')}</p>
        </div>
        <div>
          ${
            alreadyMarked
              ? `<span class="badge badge-present">Checked In (${escapeHtml(sess.my_attendance_status.toUpperCase())})</span>`
              : `<button type="button" class="btn btn-emerald btn-sm" data-self-checkin="${sess.id}">Mark Myself Present</button>`
          }
        </div>
      `;

      const btn = banner.querySelector('[data-self-checkin]');
      if (btn) {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          btn.textContent = 'Checking In...';
          const ciRes = await apiFetch(`/attendance/session/${sess.id}/checkin`, { method: 'POST' });
          btn.disabled = false;
          if (ciRes.success) {
            showToast(ciRes.message || 'Marked Present!', 'success');
            await loadStudentPersonalAttendance();
          } else {
            btn.textContent = 'Mark Myself Present';
            showToast(ciRes.error || 'Check-in failed', 'error');
          }
        });
      }

      checkinsContainer.appendChild(banner);
    });
  }

  if (!res.success) {
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:#fb7185;padding:1.25rem;">${escapeHtml(
        res.error || 'Failed to load attendance history'
      )}</td></tr>`;
    }
    return;
  }

  const stats = res.stats || {};
  const rateEl = document.getElementById('student-personal-rate');
  const standingProgress = document.getElementById('student-standing-progress');
  const pct = stats.percentage ?? 0;

  if (rateEl) {
    rateEl.textContent = `${pct}%`;
    rateEl.style.color = pct < 75 ? '#fb7185' : '#34d399';
  }
  if (standingProgress) {
    standingProgress.style.width = `${Math.min(100, Math.max(0, pct))}%`;
    standingProgress.className =
      pct < 75 ? 'attendance-progress-fill rose' : 'attendance-progress-fill emerald';
  }

  const attendedEl = document.getElementById('student-personal-attended');
  if (attendedEl) attendedEl.textContent = `${stats.presentCount ?? 0} / ${stats.totalSessions ?? 0}`;

  const lateEl = document.getElementById('student-personal-late');
  if (lateEl) lateEl.textContent = String(stats.lateCount ?? 0);

  if (tbody) {
    const history = Array.isArray(stats.sessionHistory) ? stats.sessionHistory : [];
    tbody.innerHTML = '';

    if (history.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:1.5rem;">No attendance logs recorded yet.</td></tr>';
      return;
    }

    history.forEach((rec) => {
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
        <td class="tabular-nums" style="color:var(--text-muted);">${escapeHtml(
          rec.date ? new Date(rec.date).toLocaleDateString() : '—'
        )}</td>
        <td style="text-align:right;">${badge}</td>
      `;
      tbody.appendChild(tr);
    });
  }
}
