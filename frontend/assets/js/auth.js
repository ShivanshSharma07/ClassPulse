/**
 * ClassPulse — Authentication Controller (Vanilla JS)
 * Course: GSS302 Web Development Fundamentals (HTML Forms & JS Validation)
 */

document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const alertContainer = document.getElementById('auth-alert');

  function showAlert(msg, isError = true) {
    if (!alertContainer) return;
    alertContainer.textContent = msg;
    alertContainer.className = isError ? 'alert alert-error' : 'alert alert-success';
    alertContainer.style.display = 'block';
  }

  function hideAlert() {
    if (!alertContainer) return;
    alertContainer.style.display = 'none';
  }

  // --- LOGIN SUBMISSION ---
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideAlert();

      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;

      if (!email || !password) {
        showAlert('Please fill in both academic email and password.');
        return;
      }

      // Email Format Regex Validation (GSS302 JS Syllabus)
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        showAlert('Please provide a syntactically valid email address.');
        return;
      }

      const submitBtn = loginForm.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Authenticating...';

      const res = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      submitBtn.disabled = false;
      submitBtn.textContent = originalText;

      if (res.success) {
        saveAuth(res.token, res.user);
        showAlert('Authentication successful. Redirecting...', false);
        setTimeout(() => {
          if (res.user.role === 'teacher') {
            window.location.href = '/teacher-dashboard.html';
          } else {
            window.location.href = '/student-dashboard.html';
          }
        }, 500);
      } else {
        showAlert(res.error || 'Invalid email or password.');
      }
    });

    // Check for URL query params (e.g. login.html?demo=teacher or ?email=...)
    const urlParams = new URLSearchParams(window.location.search);
    const demoRole = urlParams.get('demo') || urlParams.get('role') || urlParams.get('user');
    const demoEmail = urlParams.get('email');
    const emailField = document.getElementById('email');
    const passwordField = document.getElementById('password');

    const demoMapping = {
      teacher: { email: 'rajesh.sharma@college.edu', password: 'Password@123' },
      student1: { email: 'priya.patel@student.edu', password: 'Password@123' },
      student: { email: 'priya.patel@student.edu', password: 'Password@123' },
      student2: { email: 'rahul.verma@student.edu', password: 'Password@123' },
    };

    if (emailField && passwordField) {
      if (demoRole && demoMapping[demoRole]) {
        emailField.value = demoMapping[demoRole].email;
        passwordField.value = demoMapping[demoRole].password;
        if (urlParams.get('autologin') === '1') {
          loginForm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        }
      } else if (demoEmail) {
        emailField.value = demoEmail;
        passwordField.value = 'Password@123';
        if (urlParams.get('autologin') === '1') {
          loginForm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        }
      }
    }
  }

  // --- REGISTRATION SUBMISSION (STUDENT ONLY) ---
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideAlert();

      const name = document.getElementById('name').value.trim();
      const email = document.getElementById('email').value.trim();
      const rollNo = document.getElementById('roll_no') ? document.getElementById('roll_no').value.trim() : '';
      const department = document.getElementById('department') ? document.getElementById('department').value.trim() : 'CSE';
      const password = document.getElementById('password').value;
      const confirmPassword = document.getElementById('confirm_password').value;

      if (!name || !email || !password) {
        showAlert('Please complete all required fields.');
        return;
      }

      if (name.length < 2) {
        showAlert('Full Name must be at least 2 characters long.');
        return;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        showAlert('Please provide a valid academic email address.');
        return;
      }

      if (password.length < 6) {
        showAlert('Password must contain at least 6 characters.');
        return;
      }

      if (password !== confirmPassword) {
        showAlert('Passwords do not match. Please verify your input.');
        return;
      }

      const submitBtn = registerForm.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Enrolling...';

      const res = await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          role: 'student',
          roll_no: rollNo,
          department,
        }),
      });

      submitBtn.disabled = false;
      submitBtn.textContent = originalText;

      if (res.success) {
        saveAuth(res.token, res.user);
        showAlert('Student account enrolled successfully! Redirecting...', false);
        setTimeout(() => {
          window.location.href = '/student-dashboard.html';
        }, 600);
      } else {
        showAlert(res.error || 'Registration failed.');
      }
    });
  }
});
