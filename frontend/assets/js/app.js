/**
 * ClassPulse — Core Application & API Utility (Vanilla JS)
 * Course: GSS302 Web Development Fundamentals
 */

const API_BASE = '/api';

// --- AUTHENTICATION & TOKEN STORAGE ---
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

function logout() {
  clearAuth();
  window.location.href = '/login.html';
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

    if (res.status === 401 && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/demo-login')) {
      clearAuth();
      window.location.href = '/login.html';
      return { success: false, error: 'Session expired. Please log in again.' };
    }

    if (!res.ok) {
      return { success: false, error: data.error || `HTTP ${res.status} Error`, status: res.status };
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
    container.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:10px;';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  const bg = type === 'error' ? '#f43f5e' : type === 'success' ? '#10b981' : '#4f46e5';
  toast.style.cssText = `background:${bg};color:white;padding:12px 18px;border-radius:10px;font-size:13px;font-weight:600;box-shadow:0 4px 15px rgba(0,0,0,0.5);opacity:0;transform:translateY(10px);transition:all 0.25s ease;`;
  toast.textContent = message;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '1';
    toast.style.transform = 'translateY(0)';
  }, 10);

  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 250);
  }, 3500);
}

// --- DEMO CREDENTIALS & AUTHENTICATION FLOW ---
const DEMO_CREDENTIALS = {
  teacher: {
    name: 'Dr. Rajesh Sharma',
    email: 'rajesh.sharma@college.edu',
    password: 'Password@123',
    role: 'teacher',
  },
  student1: {
    name: 'Priya Patel',
    email: 'priya.patel@student.edu',
    password: 'Password@123',
    role: 'student',
  },
  student: {
    name: 'Priya Patel',
    email: 'priya.patel@student.edu',
    password: 'Password@123',
    role: 'student',
  },
  student2: {
    name: 'Rahul Verma',
    email: 'rahul.verma@student.edu',
    password: 'Password@123',
    role: 'student',
  },
};

// --- AUTHENTICATION VIA REAL /api/auth/login FLOW ---
async function switchDemoUser(userType) {
  const creds = DEMO_CREDENTIALS[userType];
  if (!creds) {
    showToast(`Unknown demo account: ${userType}`, 'error');
    return;
  }

  // If on login page, populate form fields and submit via standard form handler
  const loginForm = document.getElementById('login-form');
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');

  if (loginForm && emailInput && passwordInput) {
    emailInput.value = creds.email;
    passwordInput.value = creds.password;
    loginForm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    return;
  }

  // Otherwise, use the real /api/auth/login authentication endpoint
  const res = await apiFetch('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: creds.email,
      password: creds.password,
    }),
  });

  if (res.success) {
    saveAuth(res.token, res.user);
    showToast(`Authenticated as ${res.user.name} via /api/auth/login`, 'success');
    setTimeout(() => {
      if (res.user.role === 'teacher') {
        window.location.href = '/teacher-dashboard.html';
      } else {
        window.location.href = '/student-dashboard.html';
      }
    }, 400);
  } else {
    showToast(res.error || 'Authentication failed', 'error');
  }
}

// --- DATABASE HEALTH BADGE CHECKER ---
async function checkDatabaseHealth() {
  const badge = document.getElementById('db-status-badge');
  if (!badge) return;

  try {
    const res = await fetch('/api/health');
    if (res.ok) {
      const data = await res.json();
      const isConnected = data.database && data.database.connected;
      badge.textContent = isConnected ? '● MySQL: Online (Pool)' : '● MySQL: Standalone Mode';
      badge.className = isConnected ? 'badge badge-present' : 'badge badge-late';
      badge.title = data.database.notice || '';
    }
  } catch (err) {
    badge.textContent = '● DB: Offline';
    badge.className = 'badge badge-absent';
  }
}

// --- PAGE INITIALIZATION & COMMON ELEMENTS ---
document.addEventListener('DOMContentLoaded', () => {
  // Mobile Nav Toggle with accessible open/close & click-outside support
  const toggleBtn = document.querySelector('.mobile-nav-toggle');
  const navLinks = document.querySelector('.nav-links');
  if (toggleBtn && navLinks) {
    toggleBtn.setAttribute('aria-expanded', 'false');
    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isExpanded = navLinks.classList.toggle('show');
      toggleBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
      toggleBtn.textContent = isExpanded ? '✕' : '☰';
    });

    // Close mobile menu on click outside
    document.addEventListener('click', (e) => {
      if (!navLinks.contains(e.target) && !toggleBtn.contains(e.target)) {
        if (navLinks.classList.contains('show')) {
          navLinks.classList.remove('show');
          toggleBtn.setAttribute('aria-expanded', 'false');
          toggleBtn.textContent = '☰';
        }
      }
    });

    // Close mobile menu when navigating
    navLinks.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        navLinks.classList.remove('show');
        toggleBtn.setAttribute('aria-expanded', 'false');
        toggleBtn.textContent = '☰';
      });
    });
  }

  // Viva Switch Dropdown Buttons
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

  // User Profile Name Badges & Role-based Dashboard Link
  const user = getCurrentUser();
  if (user) {
    document.querySelectorAll('.current-user-name').forEach((el) => (el.textContent = user.name));
    document.querySelectorAll('.current-user-role').forEach((el) => (el.textContent = user.role));
    document.querySelectorAll('.current-user-email').forEach((el) => (el.textContent = user.email));

    // Adapt all overview/dashboard links to user's portal role
    const overviewLinks = document.querySelectorAll('#overview-link, [data-link="dashboard"]');
    overviewLinks.forEach((link) => {
      link.href = user.role === 'teacher' ? '/teacher-dashboard.html' : '/student-dashboard.html';
    });
  }

  // Poll DB Health
  checkDatabaseHealth();
});
