/**
 * ClassPulse — Secure Authentication, Multi-Step Email OTP Verification,
 * Password Reset & Faculty Invitation Controller (Vanilla ES6+)
 */

document.addEventListener('DOMContentLoaded', () => {
  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const alertContainer = document.getElementById('auth-alert');

  function showAlert(msg, type = 'error') {
    if (!alertContainer) return;
    alertContainer.textContent = msg;
    const cls =
      type === 'success'
        ? 'alert alert-success'
        : type === 'info'
          ? 'alert alert-info'
          : 'alert alert-error';
    alertContainer.className = cls;
    alertContainer.style.display = 'block';
  }

  function hideAlert() {
    if (!alertContainer) return;
    alertContainer.style.display = 'none';
  }

  function validatePasswordClient(pw) {
    if (typeof pw !== 'string' || pw.length < 8) {
      return 'Password must be at least 8 characters long.';
    }
    if (!/[A-Z]/.test(pw)) return 'Password must include at least one uppercase letter (A–Z).';
    if (!/[a-z]/.test(pw)) return 'Password must include at least one lowercase letter (a–z).';
    if (!/[0-9]/.test(pw)) return 'Password must include at least one number (0–9).';
    if (!/[^A-Za-z0-9\s]/.test(pw)) {
      return 'Password must include at least one special character (e.g. @, #, $, !, %, &).';
    }
    return null;
  }

  // --- SHOW / HIDE PASSWORD TOGGLES ---
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-toggle-password');
      const input = document.getElementById(targetId);
      if (!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.textContent = showing ? 'Show' : 'Hide';
      btn.setAttribute('aria-pressed', String(!showing));
    });
  });

  // --- REAL-TIME PASSWORD POLICY CHECKLIST ---
  function bindPasswordStrengthMeter(inputId, rulesContainerId) {
    const input = document.getElementById(inputId);
    const rulesEl = document.getElementById(rulesContainerId);
    if (!input || !rulesEl) return;

    const update = () => {
      const val = input.value || '';
      const checks = {
        length: val.length >= 8,
        upper: /[A-Z]/.test(val),
        lower: /[a-z]/.test(val),
        digit: /[0-9]/.test(val),
        special: /[^A-Za-z0-9\s]/.test(val),
      };
      Object.entries(checks).forEach(([rule, ok]) => {
        const el = rulesEl.querySelector(`[data-rule="${rule}"]`);
        if (!el) return;
        el.classList.toggle('met', ok);
        const label = el.textContent.replace(/^[\u25CB\u2713]\s*/, '');
        el.textContent = `${ok ? '\u2713' : '\u25CB'} ${label}`;
      });
    };

    input.addEventListener('input', update);
    update();
  }

  bindPasswordStrengthMeter('password', 'register-password-rules');
  bindPasswordStrengthMeter('reset_new_password', 'reset-password-rules');

  // --- REUSABLE 6-BOX OTP INPUT GRID CONTROLLER ---
  function setupOtpGrid(gridId) {
    const grid = document.getElementById(gridId);
    if (!grid) return null;
    const inputs = Array.from(grid.querySelectorAll('.otp-digit-input'));

    inputs.forEach((input, idx) => {
      input.addEventListener('input', (e) => {
        const digits = String(e.target.value || '').replace(/\D/g, '');
        if (!digits) {
          e.target.value = '';
          return;
        }
        if (digits.length > 1) {
          // Handle browser autofill or rapid multi-digit paste
          digits.slice(0, inputs.length).split('').forEach((ch, offset) => {
            if (inputs[offset]) inputs[offset].value = ch;
          });
          const focusIdx = Math.min(digits.length, inputs.length - 1);
          inputs[focusIdx].focus();
          return;
        }
        e.target.value = digits[0];
        if (idx < inputs.length - 1) {
          inputs[idx + 1].focus();
        }
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !input.value && idx > 0) {
          inputs[idx - 1].value = '';
          inputs[idx - 1].focus();
        } else if (e.key === 'ArrowLeft' && idx > 0) {
          inputs[idx - 1].focus();
        } else if (e.key === 'ArrowRight' && idx < inputs.length - 1) {
          inputs[idx + 1].focus();
        }
      });

      input.addEventListener('paste', (e) => {
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData).getData('text') || '';
        const digits = text.replace(/\D/g, '').slice(0, inputs.length);
        if (!digits) return;
        inputs.forEach((inp, i) => {
          inp.value = digits[i] || '';
        });
        const nextFocus = Math.min(digits.length, inputs.length - 1);
        inputs[nextFocus].focus();
      });
    });

    return {
      getValue() {
        return inputs.map((i) => i.value.trim()).join('');
      },
      clear() {
        inputs.forEach((i) => {
          i.value = '';
        });
        if (inputs[0]) inputs[0].focus();
      },
      focusFirst() {
        if (inputs[0]) inputs[0].focus();
      },
    };
  }

  // --- REUSABLE COUNTDOWN & COOLDOWN TIMERS ---
  function createCountdownController(displayEl, onExpire) {
    let intervalId = null;
    let remaining = 0;

    function formatMMSS(sec) {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    return {
      start(seconds) {
        if (intervalId) clearInterval(intervalId);
        remaining = Math.max(0, Math.floor(seconds));
        if (displayEl) {
          displayEl.classList.remove('expired');
          displayEl.textContent = formatMMSS(remaining);
        }
        intervalId = setInterval(() => {
          remaining -= 1;
          if (remaining <= 0) {
            clearInterval(intervalId);
            intervalId = null;
            if (displayEl) {
              displayEl.textContent = 'Expired';
              displayEl.classList.add('expired');
            }
            if (typeof onExpire === 'function') onExpire();
          } else if (displayEl) {
            displayEl.textContent = formatMMSS(remaining);
          }
        }, 1000);
      },
      stop() {
        if (intervalId) clearInterval(intervalId);
        intervalId = null;
      },
    };
  }

  function createCooldownController(buttonEl, baseLabel = 'Resend OTP') {
    let intervalId = null;
    let remaining = 0;

    return {
      start(seconds) {
        if (!buttonEl) return;
        if (intervalId) clearInterval(intervalId);
        remaining = Math.max(0, Math.floor(seconds));
        if (remaining <= 0) {
          buttonEl.disabled = false;
          buttonEl.textContent = baseLabel;
          return;
        }
        buttonEl.disabled = true;
        buttonEl.textContent = `${baseLabel} (${remaining}s)`;
        intervalId = setInterval(() => {
          remaining -= 1;
          if (remaining <= 0) {
            clearInterval(intervalId);
            intervalId = null;
            buttonEl.disabled = false;
            buttonEl.textContent = baseLabel;
          } else {
            buttonEl.textContent = `${baseLabel} (${remaining}s)`;
          }
        }, 1000);
      },
      stop() {
        if (intervalId) clearInterval(intervalId);
        intervalId = null;
        if (buttonEl) {
          buttonEl.disabled = false;
          buttonEl.textContent = baseLabel;
        }
      },
    };
  }

  // =========================================================================
  // MULTI-STEP REGISTRATION & EMAIL OTP FLOW (/register.html)
  // =========================================================================
  const registerForm = document.getElementById('register-form');
  if (registerForm) {
    const screenRegister = document.getElementById('screen-register');
    const screenOtp = document.getElementById('screen-otp');
    const screenVerified = document.getElementById('screen-verified');
    const policyNotice = document.getElementById('policy-notice');

    const step1El = document.getElementById('step-indicator-1');
    const step2El = document.getElementById('step-indicator-2');
    const step3El = document.getElementById('step-indicator-3');

    const otpTargetEmailEl = document.getElementById('otp-target-email');
    const verifiedUserEmailEl = document.getElementById('verified-user-email');
    const otpVerifyForm = document.getElementById('otp-verify-form');
    const resendOtpBtn = document.getElementById('resend-otp-btn');
    const backToRegisterBtn = document.getElementById('back-to-register-btn');

    const regOtpGrid = setupOtpGrid('register-otp-grid');
    const regExpiryTimer = createCountdownController(
      document.getElementById('otp-expiry-countdown'),
      () => showAlert('Your verification code has expired. Click "Resend OTP" to receive a new 6-digit code.')
    );
    const regCooldownTimer = createCooldownController(resendOtpBtn, 'Resend OTP');

    let pendingEmail = '';

    function setRegistrationStep(step) {
      if (screenRegister) screenRegister.style.display = step === 1 ? 'block' : 'none';
      if (screenOtp) screenOtp.style.display = step === 2 ? 'block' : 'none';
      if (screenVerified) screenVerified.style.display = step === 3 ? 'block' : 'none';
      if (policyNotice) policyNotice.style.display = step === 1 ? 'block' : 'none';

      [step1El, step2El, step3El].forEach((el, i) => {
        if (!el) return;
        const idx = i + 1;
        el.classList.toggle('active', idx === step);
        el.classList.toggle('completed', idx < step);
      });
    }

    function enterOtpVerificationScreen(email, expiresInSeconds = 300, cooldownSeconds = 60) {
      pendingEmail = email.trim().toLowerCase();
      if (otpTargetEmailEl) otpTargetEmailEl.textContent = pendingEmail;
      setRegistrationStep(2);
      if (regOtpGrid) regOtpGrid.clear();
      regExpiryTimer.start(expiresInSeconds);
      regCooldownTimer.start(cooldownSeconds);
    }

    // Step 1: Submit Registration -> Server creates pending student & emails real OTP
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideAlert();

      const name = document.getElementById('name').value.trim();
      const email = document.getElementById('email').value.trim().toLowerCase();
      const rollNo = document.getElementById('roll_no').value.trim();
      const department = document.getElementById('department').value.trim();
      const password = document.getElementById('password').value;
      const confirmPassword = document.getElementById('confirm_password').value;

      if (!name || name.length < 2) {
        showAlert('Full name must be at least 2 characters long.');
        return;
      }
      if (!email || !EMAIL_REGEX.test(email)) {
        showAlert('Please enter a valid university email address.');
        return;
      }
      if (!rollNo || rollNo.length < 3) {
        showAlert('Student roll number is required (minimum 3 characters, e.g. 21BCSE150).');
        return;
      }

      const pwError = validatePasswordClient(password);
      if (pwError) {
        showAlert(pwError);
        return;
      }
      if (password !== confirmPassword) {
        showAlert('Password and confirm password do not match.');
        return;
      }

      const submitBtn = document.getElementById('register-submit-btn');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending Verification Email...';

      const res = await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          confirm_password: confirmPassword,
          role: 'student',
          roll_no: rollNo,
          department,
        }),
      });

      submitBtn.disabled = false;
      submitBtn.textContent = originalText;

      if (res.success && res.requiresVerification) {
        showAlert(
          'A 6-digit verification code has been sent to your email. Enter it below to activate your account.',
          'success'
        );
        enterOtpVerificationScreen(
          res.email || email,
          res.expiresInSeconds || 300,
          res.resendCooldownSeconds || 60
        );
      } else if (res.code === 'ACCOUNT_PENDING_VERIFICATION') {
        showAlert(
          res.error || 'This email is already awaiting verification. Enter your OTP or request a new code.',
          'info'
        );
        enterOtpVerificationScreen(res.email || email, 300, 0);
      } else {
        showAlert(res.error || 'Registration failed. Please verify your details and try again.');
      }
    });

    // Step 2: Verify 6-Digit OTP -> Server activates student account
    if (otpVerifyForm) {
      otpVerifyForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideAlert();

        const otp = regOtpGrid ? regOtpGrid.getValue() : '';
        if (!/^\d{6}$/.test(otp)) {
          showAlert('Please enter all 6 numeric digits of your verification code.');
          return;
        }

        const verifyBtn = document.getElementById('otp-verify-submit-btn');
        const originalText = verifyBtn.textContent;
        verifyBtn.disabled = true;
        verifyBtn.textContent = 'Verifying Code...';

        const res = await apiFetch('/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({ email: pendingEmail, otp }),
        });

        verifyBtn.disabled = false;
        verifyBtn.textContent = originalText;

        if (res.success && res.verified) {
          regExpiryTimer.stop();
          regCooldownTimer.stop();
          if (res.token && res.user) {
            saveAuth(res.token, res.user);
          }
          hideAlert();
          if (verifiedUserEmailEl) {
            verifiedUserEmailEl.textContent = (res.user && res.user.email) || pendingEmail;
          }
          setRegistrationStep(3);
        } else {
          showAlert(res.error || 'Invalid or expired verification code.');
          if (res.code === 'OTP_MAX_ATTEMPTS' || res.code === 'OTP_EXPIRED') {
            regExpiryTimer.stop();
            if (regOtpGrid) regOtpGrid.clear();
          }
        }
      });
    }

    // Resend Verification OTP
    if (resendOtpBtn) {
      resendOtpBtn.addEventListener('click', async () => {
        if (!pendingEmail) return;
        hideAlert();
        resendOtpBtn.disabled = true;
        resendOtpBtn.textContent = 'Sending...';

        const res = await apiFetch('/auth/resend-otp', {
          method: 'POST',
          body: JSON.stringify({ email: pendingEmail, purpose: 'email_verification' }),
        });

        if (res.success) {
          showAlert('A fresh 6-digit verification code has been emailed. Previous codes are now invalid.', 'success');
          if (regOtpGrid) regOtpGrid.clear();
          regExpiryTimer.start(res.expiresInSeconds || 300);
          regCooldownTimer.start(res.resendCooldownSeconds || 60);
        } else {
          showAlert(res.error || 'Unable to resend verification code right now.');
          if (res.retryAfterSeconds) {
            regCooldownTimer.start(res.retryAfterSeconds);
          } else {
            resendOtpBtn.disabled = false;
            resendOtpBtn.textContent = 'Resend OTP';
          }
        }
      });
    }

    if (backToRegisterBtn) {
      backToRegisterBtn.addEventListener('click', () => {
        regExpiryTimer.stop();
        regCooldownTimer.stop();
        hideAlert();
        setRegistrationStep(1);
      });
    }
  }

  // =========================================================================
  // LOGIN, UNVERIFIED OTP, FORGOT/RESET PASSWORD & FACULTY INVITE (/login.html)
  // =========================================================================
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    const loginPanel = document.getElementById('login-panel');
    const unverifiedOtpPanel = document.getElementById('unverified-otp-panel');
    const forgotPasswordPanel = document.getElementById('forgot-password-panel');
    const facultyInvitePanel = document.getElementById('faculty-invite-panel');
    const demoSwitcherCard = document.getElementById('demo-switcher-card');
    const headingEl = document.getElementById('login-page-heading');
    const subheadingEl = document.getElementById('login-page-subheading');

    const unverifiedCtaBox = document.getElementById('unverified-cta-box');
    const openUnverifiedOtpBtn = document.getElementById('open-unverified-otp-btn');
    const openForgotPasswordBtn = document.getElementById('open-forgot-password-btn');

    const loginOtpTargetEmailEl = document.getElementById('login-otp-target-email');
    const loginVerifyOtpForm = document.getElementById('login-verify-otp-form');
    const loginResendOtpBtn = document.getElementById('login-resend-otp-btn');

    const forgotRequestForm = document.getElementById('forgot-request-form');
    const resetPasswordForm = document.getElementById('reset-password-form');
    const resetTargetEmailEl = document.getElementById('reset-target-email');
    const resetResendOtpBtn = document.getElementById('reset-resend-otp-btn');

    const facultyInviteForm = document.getElementById('faculty-invite-form');

    const loginOtpGrid = setupOtpGrid('login-otp-grid');
    const resetOtpGrid = setupOtpGrid('reset-otp-grid');
    const loginResendCooldown = createCooldownController(loginResendOtpBtn, 'Resend OTP');
    const resetResendCooldown = createCooldownController(resetResendOtpBtn, 'Resend OTP');
    const resetExpiryTimer = createCountdownController(
      document.getElementById('reset-expiry-countdown'),
      () => showAlert('Your password reset code has expired. Click "Resend OTP" to request a new code.')
    );

    let unverifiedEmail = '';
    let resetEmail = '';
    let activeInviteToken = '';

    function showPanel(panelName) {
      if (loginPanel) loginPanel.style.display = panelName === 'login' ? 'block' : 'none';
      if (unverifiedOtpPanel) unverifiedOtpPanel.style.display = panelName === 'unverified' ? 'block' : 'none';
      if (forgotPasswordPanel) forgotPasswordPanel.style.display = panelName === 'forgot' ? 'block' : 'none';
      if (facultyInvitePanel) facultyInvitePanel.style.display = panelName === 'invite' ? 'block' : 'none';
      if (demoSwitcherCard) demoSwitcherCard.style.display = panelName === 'login' ? 'block' : 'none';

      if (headingEl && subheadingEl) {
        if (panelName === 'forgot') {
          headingEl.textContent = 'Account Recovery';
          subheadingEl.textContent = 'Reset your password securely with a 6-digit email OTP';
        } else if (panelName === 'unverified') {
          headingEl.textContent = 'Email Verification Required';
          subheadingEl.textContent = 'Confirm ownership of your university email to sign in';
        } else if (panelName === 'invite') {
          headingEl.textContent = 'Faculty Invitation';
          subheadingEl.textContent = 'Complete your authorized ClassPulse faculty account setup';
        } else {
          headingEl.textContent = 'Academic Sign In';
          subheadingEl.textContent = 'Enter your verified university credentials to access lecture portals';
        }
      }
    }

    document.querySelectorAll('[data-back-to-login]').forEach((btn) => {
      btn.addEventListener('click', () => {
        resetExpiryTimer.stop();
        loginResendCooldown.stop();
        resetResendCooldown.stop();
        hideAlert();
        if (unverifiedCtaBox) unverifiedCtaBox.style.display = 'none';
        showPanel('login');
      });
    });

    // --- STANDARD LOGIN SUBMIT ---
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideAlert();
      if (unverifiedCtaBox) unverifiedCtaBox.style.display = 'none';

      const email = document.getElementById('email').value.trim().toLowerCase();
      const password = document.getElementById('password').value;

      if (!email || !password) {
        showAlert('Please fill in both university email and password.');
        return;
      }
      if (!EMAIL_REGEX.test(email)) {
        showAlert('Please provide a valid email address.');
        return;
      }

      const submitBtn = document.getElementById('login-submit-btn');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Authenticating...';

      const res = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      submitBtn.disabled = false;
      submitBtn.textContent = originalText;

      if (res.success && res.token && res.user) {
        saveAuth(res.token, res.user);
        showAlert('Authentication successful. Redirecting...', 'success');
        setTimeout(() => {
          window.location.href =
            res.user.role === 'teacher' ? '/teacher-dashboard.html' : '/student-dashboard.html';
        }, 450);
      } else if (res.code === 'EMAIL_NOT_VERIFIED') {
        unverifiedEmail = res.email || email;
        showAlert(res.error || 'Please verify your email address before signing in.');
        if (unverifiedCtaBox) unverifiedCtaBox.style.display = 'block';
      } else {
        showAlert(res.error || 'Invalid email or password credentials.');
      }
    });

    // --- INLINE UNVERIFIED ACCOUNT OTP VERIFICATION ---
    if (openUnverifiedOtpBtn) {
      openUnverifiedOtpBtn.addEventListener('click', () => {
        hideAlert();
        if (loginOtpTargetEmailEl) loginOtpTargetEmailEl.textContent = unverifiedEmail;
        showPanel('unverified');
        if (loginOtpGrid) loginOtpGrid.clear();
      });
    }

    if (loginVerifyOtpForm) {
      loginVerifyOtpForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideAlert();
        const otp = loginOtpGrid ? loginOtpGrid.getValue() : '';
        if (!/^\d{6}$/.test(otp)) {
          showAlert('Please enter all 6 numeric digits of your verification code.');
          return;
        }

        const btn = document.getElementById('login-verify-otp-submit-btn');
        const orig = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Verifying...';

        const res = await apiFetch('/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({ email: unverifiedEmail, otp }),
        });

        btn.disabled = false;
        btn.textContent = orig;

        if (res.success && res.token && res.user) {
          saveAuth(res.token, res.user);
          showAlert('Email verified! Redirecting to your dashboard...', 'success');
          setTimeout(() => {
            window.location.href =
              res.user.role === 'teacher' ? '/teacher-dashboard.html' : '/student-dashboard.html';
          }, 500);
        } else {
          showAlert(res.error || 'Invalid or expired verification code.');
        }
      });
    }

    if (loginResendOtpBtn) {
      loginResendOtpBtn.addEventListener('click', async () => {
        if (!unverifiedEmail) return;
        hideAlert();
        loginResendOtpBtn.disabled = true;
        loginResendOtpBtn.textContent = 'Sending...';

        const res = await apiFetch('/auth/resend-otp', {
          method: 'POST',
          body: JSON.stringify({ email: unverifiedEmail, purpose: 'email_verification' }),
        });

        if (res.success) {
          showAlert('A new 6-digit verification code has been emailed.', 'success');
          if (loginOtpGrid) loginOtpGrid.clear();
          loginResendCooldown.start(res.resendCooldownSeconds || 60);
        } else {
          showAlert(res.error || 'Unable to resend OTP right now.');
          if (res.retryAfterSeconds) {
            loginResendCooldown.start(res.retryAfterSeconds);
          } else {
            loginResendOtpBtn.disabled = false;
            loginResendOtpBtn.textContent = 'Resend OTP';
          }
        }
      });
    }

    // --- FORGOT PASSWORD & OTP RESET FLOW ---
    if (openForgotPasswordBtn) {
      openForgotPasswordBtn.addEventListener('click', () => {
        hideAlert();
        const currentLoginEmail = document.getElementById('email')?.value.trim() || '';
        const forgotEmailInput = document.getElementById('forgot_email');
        if (forgotEmailInput && currentLoginEmail) {
          forgotEmailInput.value = currentLoginEmail;
        }
        if (forgotRequestForm) forgotRequestForm.style.display = 'block';
        if (resetPasswordForm) resetPasswordForm.style.display = 'none';
        showPanel('forgot');
      });
    }

    if (forgotRequestForm) {
      forgotRequestForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideAlert();

        const email = document.getElementById('forgot_email').value.trim().toLowerCase();
        if (!email || !EMAIL_REGEX.test(email)) {
          showAlert('Please enter a valid university email address.');
          return;
        }

        const btn = document.getElementById('forgot-request-btn');
        const orig = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Sending Reset Code...';

        const res = await apiFetch('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });

        btn.disabled = false;
        btn.textContent = orig;

        if (res.success) {
          resetEmail = email;
          if (resetTargetEmailEl) resetTargetEmailEl.textContent = resetEmail;
          forgotRequestForm.style.display = 'none';
          if (resetPasswordForm) resetPasswordForm.style.display = 'block';
          if (resetOtpGrid) resetOtpGrid.clear();
          resetExpiryTimer.start(res.expiresInSeconds || 300);
          resetResendCooldown.start(res.resendCooldownSeconds || 60);
          showAlert(
            res.message || 'If an active verified account exists, a 6-digit reset code has been sent.',
            'success'
          );
        } else {
          showAlert(res.error || 'Unable to send password reset code.');
        }
      });
    }

    if (resetResendOtpBtn) {
      resetResendOtpBtn.addEventListener('click', async () => {
        if (!resetEmail) return;
        hideAlert();
        resetResendOtpBtn.disabled = true;
        resetResendOtpBtn.textContent = 'Sending...';

        const res = await apiFetch('/auth/resend-otp', {
          method: 'POST',
          body: JSON.stringify({ email: resetEmail, purpose: 'password_reset' }),
        });

        if (res.success) {
          showAlert('A fresh 6-digit password reset code has been emailed.', 'success');
          if (resetOtpGrid) resetOtpGrid.clear();
          resetExpiryTimer.start(res.expiresInSeconds || 300);
          resetResendCooldown.start(res.resendCooldownSeconds || 60);
        } else {
          showAlert(res.error || 'Unable to resend reset code.');
          if (res.retryAfterSeconds) {
            resetResendCooldown.start(res.retryAfterSeconds);
          } else {
            resetResendOtpBtn.disabled = false;
            resetResendOtpBtn.textContent = 'Resend OTP';
          }
        }
      });
    }

    if (resetPasswordForm) {
      resetPasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideAlert();

        const otp = resetOtpGrid ? resetOtpGrid.getValue() : '';
        const newPassword = document.getElementById('reset_new_password').value;
        const confirmPassword = document.getElementById('reset_confirm_password').value;

        if (!/^\d{6}$/.test(otp)) {
          showAlert('Please enter all 6 numeric digits of your password reset code.');
          return;
        }
        const pwErr = validatePasswordClient(newPassword);
        if (pwErr) {
          showAlert(pwErr);
          return;
        }
        if (newPassword !== confirmPassword) {
          showAlert('New password and confirm password do not match.');
          return;
        }

        const btn = document.getElementById('reset-password-submit-btn');
        const orig = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Updating Password...';

        const res = await apiFetch('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({
            email: resetEmail,
            otp,
            new_password: newPassword,
            confirm_password: confirmPassword,
          }),
        });

        btn.disabled = false;
        btn.textContent = orig;

        if (res.success) {
          resetExpiryTimer.stop();
          resetResendCooldown.stop();
          document.getElementById('reset_new_password').value = '';
          document.getElementById('reset_confirm_password').value = '';
          const emailField = document.getElementById('email');
          if (emailField) emailField.value = resetEmail;
          showPanel('login');
          showAlert(
            res.message || 'Password updated successfully! All previous sessions were revoked. Please sign in.',
            'success'
          );
        } else {
          showAlert(res.error || 'Unable to reset password. Verify your OTP and try again.');
        }
      });
    }

    // --- FACULTY INVITATION ACTIVATION (?invite=<token>) ---
    if (facultyInviteForm) {
      facultyInviteForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideAlert();

        const password = document.getElementById('invite_password').value;
        const confirmPassword = document.getElementById('invite_confirm_password').value;

        const pwErr = validatePasswordClient(password);
        if (pwErr) {
          showAlert(pwErr);
          return;
        }
        if (password !== confirmPassword) {
          showAlert('Password and confirm password do not match.');
          return;
        }

        const btn = document.getElementById('faculty-invite-submit-btn');
        const orig = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Activating Faculty Account...';

        const res = await apiFetch('/auth/faculty/accept-invite', {
          method: 'POST',
          body: JSON.stringify({
            token: activeInviteToken,
            password,
            confirm_password: confirmPassword,
          }),
        });

        btn.disabled = false;
        btn.textContent = orig;

        if (res.success && res.token && res.user) {
          saveAuth(res.token, res.user);
          showAlert('Faculty account activated! Redirecting to Faculty Portal...', 'success');
          setTimeout(() => {
            window.location.href = '/teacher-dashboard.html';
          }, 500);
        } else {
          showAlert(res.error || 'Invitation is invalid, expired, or already used.');
        }
      });
    }

    // --- URL PARAMS: INVITE TOKEN, DEMO AUTOLOGIN, PREFILL EMAIL ---
    const urlParams = new URLSearchParams(window.location.search);
    const inviteToken = urlParams.get('invite');
    const demoRole = urlParams.get('demo') || urlParams.get('role');
    const prefillEmail = urlParams.get('email');
    const emailField = document.getElementById('email');

    if (inviteToken && inviteToken.trim().length >= 32) {
      activeInviteToken = inviteToken.trim();
      showPanel('invite');
    } else if (demoRole && urlParams.get('autologin') === '1' && typeof switchDemoUser === 'function') {
      switchDemoUser(demoRole);
    } else if (prefillEmail && emailField) {
      emailField.value = prefillEmail;
    }
  }
});
