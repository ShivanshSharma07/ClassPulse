/**
 * ClassPulse — Core Application, Auth Storage, Real-Time Socket.IO & API Utility (Vanilla ES6+)
 */

const API_BASE = '/api';

// --- SHARED SAFE UTILITIES ---
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatDateTime(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// --- AUTHENTICATION & SESSION STORAGE ---
function getToken() {
  return localStorage.getItem('classpulse_token');
}

function getCurrentUser() {
  const userJson = localStorage.getItem('classpulse_user');
  try {
    return userJson ? JSON.parse(userJson) : null;
  } catch {
    return null;
  }
}

function saveAuth(token, user) {
  localStorage.setItem('classpulse_token', token);
  localStorage.setItem('classpulse_user', JSON.stringify(user));
}

function clearAuth() {
  localStorage.removeItem('classpulse_token');
  localStorage.removeItem('classpulse_user');
}

async function logout() {
  const token = getToken();
  if (token) {
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
    } catch {
      // Proceed with local cleanup even if offline
    }
  }
  clearAuth();
  window.location.href = '/login.html';
}

// --- REAL-TIME SOCKET.IO CLIENT HELPER ---
function connectRealtime(initialSessionId, handlers = {}) {
  const token = getToken();
  if (!token || typeof window.io !== 'function') {
    return {
      socket: null,
      joinSession() {},
      disconnect() {},
    };
  }

  let currentSessionId = initialSessionId ? parseInt(initialSessionId, 10) : null;
  const socket = window.io({
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
  });

  const emitJoin = (sid) => {
    socket.emit('session:join', sid, (ack) => {
      if (ack && ack.ok === false && typeof handlers.onSessionError === 'function') {
        handlers.onSessionError(ack);
      }
    });
  };

  socket.on('connect', () => {
    if (Number.isInteger(currentSessionId) && currentSessionId > 0) {
      emitJoin(currentSessionId);
    }
    if (typeof handlers.onConnect === 'function') {
      handlers.onConnect(socket);
    }
  });

  socket.on('session:error', (payload) => {
    if (typeof handlers.onSessionError === 'function') {
      handlers.onSessionError(payload);
    }
  });

  Object.entries(handlers).forEach(([eventName, fn]) => {
    if (eventName === 'onConnect' || eventName === 'onSessionError' || typeof fn !== 'function') return;
    socket.on(eventName, (payload) => {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[ClassPulse Realtime] Handler error for ${eventName}:`, err);
      }
    });
  });

  return {
    socket,
    joinSession(nextSessionId) {
      const parsed = parseInt(nextSessionId, 10);
      if (Number.isInteger(currentSessionId) && currentSessionId > 0 && currentSessionId !== parsed) {
        socket.emit('session:leave', currentSessionId);
      }
      currentSessionId = Number.isInteger(parsed) && parsed > 0 ? parsed : null;
      if (currentSessionId && socket.connected) {
        emitJoin(currentSessionId);
      }
    },
    disconnect() {
      socket.disconnect();
    },
  };
}

// --- SECURE API FETCH WRAPPER ---
async function apiFetch(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });

    const data = await res.json().catch(() => ({}));

    const isPublicAuthRoute =
      endpoint.includes('/auth/login') ||
      endpoint.includes('/auth/register') ||
      endpoint.includes('/auth/verify-email') ||
      endpoint.includes('/auth/resend-otp') ||
      endpoint.includes('/auth/forgot-password') ||
      endpoint.includes('/auth/reset-password') ||
      endpoint.includes('/auth/faculty/accept-invite') ||
      endpoint.includes('/auth/demo-login') ||
      endpoint.includes('/auth/logout');

    if (res.status === 401 && !isPublicAuthRoute) {
      clearAuth();
      window.location.href = '/login.html';
      return { success: false, error: 'Session expired. Please sign in again.' };
    }

    if (!res.ok) {
      return {
        ...data,
        success: false,
        error: data.error || `Request failed (HTTP ${res.status})`,
        status: res.status,
      };
    }

    return { success: true, ...data };
  } catch (err) {
    console.error(`API Error on ${endpoint}:`, err);
    return { success: false, error: err.message || 'Network connection failed' };
  }
}

// --- TOAST NOTIFICATIONS ---
function showToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.setAttribute('aria-live', 'polite');
    container.style.cssText =
      'position:fixed;bottom:20px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:10px;max-width:360px;';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  const bg =
    type === 'error' ? '#e11d48' : type === 'success' ? '#059669' : '#4f46e5';
  toast.style.cssText = `background:${bg};color:white;padding:11px 16px;border-radius:10px;font-size:13px;font-weight:600;box-shadow:0 8px 20px rgba(0,0,0,0.45);opacity:0;transform:translateY(8px);transition:opacity 0.18s ease, transform 0.18s ease;`;
  toast.textContent = message;

  container.appendChild(toast);
  requestAnimationFrame(() => {
    toast.style.opacity = '1';
    toast.style.transform = 'translateY(0)';
  });

  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 200);
  }, 3500);
}

// --- AUTHORIZED DEMO AUTHENTICATION FLOW (Zero Client-Side Passwords) ---
const VALID_DEMO_ROLES = new Set(['teacher', 'teacher2', 'student1', 'student', 'student2']);

async function switchDemoUser(userType) {
  const normalizedRole = typeof userType === 'string' ? userType.trim().toLowerCase() : '';
  if (!VALID_DEMO_ROLES.has(normalizedRole)) {
    showToast('Unknown demonstration persona selected.', 'error');
    return;
  }

  const res = await apiFetch('/auth/demo-login', {
    method: 'POST',
    body: JSON.stringify({ userType: normalizedRole }),
  });

  if (res.success && res.token && res.user) {
    saveAuth(res.token, res.user);
    showToast(`Signed in as ${res.user.name}`, 'success');
    setTimeout(() => {
      window.location.href =
        res.user.role === 'teacher'
          ? '/teacher-dashboard.html'
          : '/student-dashboard.html';
    }, 300);
  } else {
    showToast(res.error || 'Demonstration sign-in failed', 'error');
  }
}

// --- PROTECTED DIAGNOSTICS HEALTH CHECKER (Only invoked on authenticated admin/faculty diagnostics panel) ---
function updateStatusNode(el, state, label) {
  if (!el) return;
  el.className = `status-indicator ${state}`;
  el.innerHTML = '';
  const dot = document.createElement('span');
  dot.className = 'status-dot';
  dot.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span');
  text.textContent = label;
  el.appendChild(dot);
  el.appendChild(text);
}

async function checkDatabaseHealth() {
  const diagnosticsPanel = document.getElementById('faculty-diagnostics-panel');
  if (!diagnosticsPanel) return;

  const backendEl = document.getElementById('diag-backend-status');
  const mysqlEl = document.getElementById('diag-mysql-status');
  const envEl = document.getElementById('diag-environment');
  const versionEl = document.getElementById('diag-version');

  if (backendEl) updateStatusNode(backendEl, 'checking', 'Checking...');
  if (mysqlEl) updateStatusNode(mysqlEl, 'checking', 'Checking...');

  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    const isMysqlConnected = Boolean(data.database && data.database.connected === true);
    const dbMode = data.database?.mode || (isMysqlConnected ? 'mysql' : 'disconnected');

    if (backendEl) updateStatusNode(backendEl, res.ok ? 'connected' : 'disconnected', res.ok ? 'Connected' : 'Degraded');
    if (mysqlEl) {
      const label = isMysqlConnected
        ? 'MySQL Connected'
        : dbMode === 'demo_fallback'
        ? 'Demo Fallback (In-Memory)'
        : 'Disconnected';
      updateStatusNode(mysqlEl, isMysqlConnected ? 'connected' : 'disconnected', label);
    }
    if (envEl && data.environment) {
      envEl.textContent =
        data.environment.charAt(0).toUpperCase() + data.environment.slice(1);
    }
    if (versionEl && data.version) {
      versionEl.textContent = `v${data.version}`;
    }
  } catch {
    if (backendEl) updateStatusNode(backendEl, 'disconnected', 'Disconnected');
    if (mysqlEl) updateStatusNode(mysqlEl, 'disconnected', 'Disconnected');
    if (envEl) envEl.textContent = 'Unavailable';
  }
}

// --- PAGE INITIALIZATION & COMMON ELEMENTS ---
document.addEventListener('DOMContentLoaded', () => {
  // Accessible Mobile Navigation Toggle (supports landing .nav-menu and portal .sidebar)
  const toggleBtn = document.querySelector('.mobile-nav-toggle');
  const navMenu = document.querySelector('.nav-menu');
  const sidebar = document.querySelector('.dashboard-layout .sidebar');

  if (toggleBtn && (navMenu || sidebar)) {
    const targetMenu = navMenu || sidebar;
    const openClass = navMenu ? 'show' : 'mobile-open';
    toggleBtn.setAttribute('aria-expanded', 'false');

    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isExpanded = targetMenu.classList.toggle(openClass);
      toggleBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
      toggleBtn.textContent = isExpanded ? '✕' : '☰';
    });

    document.addEventListener('click', (e) => {
      if (!targetMenu.contains(e.target) && !toggleBtn.contains(e.target)) {
        if (targetMenu.classList.contains(openClass)) {
          targetMenu.classList.remove(openClass);
          toggleBtn.setAttribute('aria-expanded', 'false');
          toggleBtn.textContent = '☰';
        }
      }
    });

    targetMenu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        targetMenu.classList.remove(openClass);
        toggleBtn.setAttribute('aria-expanded', 'false');
        toggleBtn.textContent = '☰';
      });
    });
  }

  // Viva Demo Account Buttons
  document.querySelectorAll('[data-demo-role]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const role = btn.getAttribute('data-demo-role');
      switchDemoUser(role);
    });
  });

  // Logout Buttons
  document.querySelectorAll('[data-action="logout"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      logout();
    });
  });

  // Populate User Name / Role & Role-Aware Dashboard Links
  const user = getCurrentUser();
  if (user) {
    document.querySelectorAll('.current-user-name').forEach((el) => {
      el.textContent = user.name;
    });
    document.querySelectorAll('.current-user-role').forEach((el) => {
      el.textContent = user.role;
    });
    document.querySelectorAll('.current-user-email').forEach((el) => {
      el.textContent = user.email;
    });

    const dashboardHref =
      user.role === 'teacher' ? '/teacher-dashboard.html' : '/student-dashboard.html';
    document
      .querySelectorAll('#overview-link, [data-link="dashboard"]')
      .forEach((link) => {
        link.href = dashboardHref;
      });
  }
});
