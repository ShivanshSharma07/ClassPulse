/**
 * ClassPulse — Profile & Account Settings Controller (Vanilla ES6+)
 * Synchronizes user profile with /api/auth/me and /api/auth/profile,
 * and exposes live system diagnostics strictly for authenticated faculty accounts.
 */

document.addEventListener('DOMContentLoaded', async () => {
  const localUser = getCurrentUser();
  if (!localUser) {
    window.location.href = '/login.html';
    return;
  }

  const overviewLink = document.getElementById('overview-link');
  if (overviewLink) {
    overviewLink.href =
      localUser.role === 'teacher' ? '/teacher-dashboard.html' : '/student-dashboard.html';
  }

  // Fetch authoritative profile from backend
  const meRes = await apiFetch('/auth/me');
  const activeUser = meRes.success && meRes.user ? meRes.user : localUser;
  if (meRes.success && meRes.user) {
    saveAuth(getToken(), meRes.user);
  }

  populateProfileForm(activeUser);

  // Protected Faculty Diagnostics Panel (not shown to students or public visitors)
  const diagnosticsPanel = document.getElementById('faculty-diagnostics-panel');
  if (diagnosticsPanel && activeUser.role === 'teacher') {
    diagnosticsPanel.style.display = 'block';
    checkDatabaseHealth();

    const refreshBtn = document.getElementById('diag-refresh-btn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        refreshBtn.disabled = true;
        await checkDatabaseHealth();
        refreshBtn.disabled = false;
      });
    }
  }

  const form = document.getElementById('profile-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const updatedName = document.getElementById('profile-name').value.trim();
      const updatedRoll = document.getElementById('profile-roll-no').value.trim();
      const updatedDept = document.getElementById('profile-department').value.trim();

      if (updatedName.length < 2) {
        showToast('Full name must be at least 2 characters.', 'error');
        return;
      }

      const submitBtn = form.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';

      const res = await apiFetch('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: updatedName,
          roll_no: updatedRoll,
          department: updatedDept,
        }),
      });

      submitBtn.disabled = false;
      submitBtn.textContent = originalText;

      if (res.success && res.user) {
        saveAuth(getToken(), res.user);
        document.querySelectorAll('.current-user-name').forEach((el) => {
          el.textContent = res.user.name;
        });
        showToast('Profile updated successfully.', 'success');
      } else {
        showToast(res.error || 'Failed to update profile', 'error');
      }
    });
  }
});

function populateProfileForm(user) {
  const nameEl = document.getElementById('profile-name');
  const emailEl = document.getElementById('profile-email');
  const roleEl = document.getElementById('profile-role');
  const rollEl = document.getElementById('profile-roll-no');
  const deptEl = document.getElementById('profile-department');

  if (nameEl) nameEl.value = user.name || '';
  if (emailEl) emailEl.value = user.email || '';
  if (roleEl) roleEl.value = user.role ? user.role.toUpperCase() : '';
  if (rollEl) rollEl.value = user.roll_no || '';
  if (deptEl) deptEl.value = user.department || '';
}
