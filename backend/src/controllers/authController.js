import bcrypt from 'bcryptjs';
import { dataService } from '../services/dataService.js';
import { generateToken, revokeToken } from '../middleware/auth.js';
import {
  getOtpConfig,
  generateNumericOtp,
  hashOtp,
  verifyOtpHash,
  generateSecureInviteToken,
  hashInviteToken,
  validateStrongPassword,
  validateRollNumber,
  isSixDigitOtp,
} from '../services/otpService.js';
import {
  isSmtpConfigured,
  verifySmtpConnection,
  sendVerificationOtpEmail,
  sendPasswordResetOtpEmail,
  sendFacultyInviteEmail,
  sendSmtpDiagnosticTestEmail,
} from '../services/emailService.js';

const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const BCRYPT_ROUNDS = 10;
// Pre-computed bcrypt hash used when an email does not exist to prevent login timing leaks
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('ClassPulse!DummyTimingGuard2025', BCRYPT_ROUNDS);

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department,
    roll_no: user.roll_no,
    email_verified: Boolean(user.email_verified),
    account_status: user.account_status || (user.email_verified ? 'active' : 'pending_verification'),
    email_verified_at: user.email_verified_at || null,
    created_at: user.created_at || null,
  };
}

function getAppBaseUrl(req) {
  const configured = (process.env.APP_URL || process.env.FRONTEND_URL || '').trim();
  if (configured) return configured.replace(/\/+$/, '');
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.get('host') || `localhost:${process.env.PORT || 3000}`;
  return `${proto}://${host}`;
}

/**
 * POST /api/auth/register
 * Multi-step student registration: validates fields, creates pending_verification student,
 * stores salted HMAC-SHA256 OTP hash, and sends a real verification email via Nodemailer SMTP.
 * NEVER returns a JWT token or OTP; account cannot log in until email is verified.
 */
export async function register(req, res) {
  let createdUserId = null;
  try {
    const body = req.body || {};
    const { name, email, password, role, roll_no, department } = body;
    const confirmPassword =
      body.confirm_password !== undefined ? body.confirm_password : body.confirmPassword;

    if (!name || typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
      res.status(400).json({ success: false, error: 'Full name is required (2–100 characters).' });
      return;
    }

    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim()) || email.trim().length > 150) {
      res.status(400).json({ success: false, error: 'A valid university email address is required.' });
      return;
    }

    if (role !== undefined && role !== null && String(role).trim().toLowerCase() !== 'student') {
      res.status(403).json({
        success: false,
        error:
          'Public registration is restricted to students only. Faculty accounts must be provisioned via an authorized institutional invitation.',
      });
      return;
    }

    const passwordCheck = validateStrongPassword(password);
    if (!passwordCheck.valid) {
      res.status(400).json({ success: false, error: passwordCheck.error });
      return;
    }

    if (confirmPassword !== undefined && confirmPassword !== password) {
      res.status(400).json({
        success: false,
        error: 'Password and confirm password do not match.',
      });
      return;
    }

    const rollCheck = validateRollNumber(roll_no);
    if (!rollCheck.valid) {
      res.status(400).json({ success: false, error: rollCheck.error });
      return;
    }

    const cleanDepartment =
      typeof department === 'string' && department.trim().length >= 2
        ? department.trim().slice(0, 150)
        : 'Computer Science & Engineering';

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await dataService.findUserByEmail(normalizedEmail);
    if (existingUser) {
      if (!existingUser.email_verified && existingUser.account_status === 'pending_verification') {
        res.status(409).json({
          success: false,
          code: 'ACCOUNT_PENDING_VERIFICATION',
          email: normalizedEmail,
          error: `An account for '${normalizedEmail}' is already registered and awaiting email verification. Please enter your OTP or request a new verification code.`,
        });
        return;
      }
      res.status(409).json({
        success: false,
        code: 'EMAIL_ALREADY_REGISTERED',
        error: `An account with email '${normalizedEmail}' already exists. Please sign in instead.`,
      });
      return;
    }

    if (!isSmtpConfigured()) {
      res.status(424).json({
        success: false,
        code: 'SMTP_NOT_CONFIGURED',
        error:
          'Email verification service is not configured on this server. Ask your administrator to configure SMTP credentials before registering.',
      });
      return;
    }

    const cfg = getOtpConfig();
    const password_hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const otp = generateNumericOtp();
    const otp_hash = hashOtp(otp);
    const expires_at = new Date(Date.now() + cfg.expiryMs);

    const { user } = await dataService.createPendingStudentWithOtp({
      name: name.trim(),
      email: normalizedEmail,
      password_hash,
      roll_no: rollCheck.value,
      department: cleanDepartment,
      otp_hash,
      expires_at,
    });
    createdUserId = user.id;

    await sendVerificationOtpEmail({
      to: normalizedEmail,
      name: user.name,
      otp,
      expiresMinutes: cfg.expiryMinutes,
    });

    res.status(201).json({
      success: true,
      requiresVerification: true,
      message:
        'Registration initiated. A 6-digit verification code has been sent to your email address. Enter the code to activate your account.',
      email: user.email,
      expiresInSeconds: cfg.expiryMinutes * 60,
      resendCooldownSeconds: cfg.cooldownSeconds,
      user: sanitizeUser(user),
    });
  } catch (err) {
    // Roll back pending account creation if real SMTP delivery fails so the user can retry cleanly
    if (createdUserId) {
      try {
        await dataService.deleteUserById(createdUserId);
      } catch {
        // Ignore cleanup errors
      }
    }
    const status = err.status && Number.isInteger(err.status) ? err.status : 500;
    res.status(status).json({
      success: false,
      code: err.code || undefined,
      error: err.message || 'Registration failed.',
    });
  }
}

/**
 * POST /api/auth/verify-email
 * Verifies a 6-digit OTP against the latest unconsumed salted HMAC hash,
 * enforces expiry and maximum attempt lockout, marks the OTP consumed,
 * activates the student account, and issues a JWT session token.
 */
export async function verifyEmail(req, res) {
  try {
    const { email, otp } = req.body || {};

    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      res.status(400).json({ success: false, error: 'A valid email address is required.' });
      return;
    }

    if (!isSixDigitOtp(otp)) {
      res.status(400).json({
        success: false,
        code: 'OTP_FORMAT_INVALID',
        error: 'Please enter the exact 6-digit numeric verification code sent to your email.',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await dataService.findUserByEmail(normalizedEmail);
    if (!user) {
      res.status(400).json({
        success: false,
        code: 'OTP_INVALID',
        error: 'Invalid email address or verification code.',
      });
      return;
    }

    if (user.account_status === 'disabled') {
      res.status(403).json({
        success: false,
        code: 'ACCOUNT_DISABLED',
        error: 'This account has been disabled by the academic administration.',
      });
      return;
    }

    if (user.email_verified && user.account_status === 'active') {
      res.status(400).json({
        success: false,
        code: 'ALREADY_VERIFIED',
        error: 'This email address is already verified. Please sign in to your account.',
      });
      return;
    }

    const cfg = getOtpConfig();
    const latestActive = await dataService.getLatestActiveOtp(user.id, 'email_verification');
    if (!latestActive) {
      const latestAny = await dataService.getLatestOtpAny(user.id, 'email_verification');
      if (latestAny && latestAny.consumed_at) {
        res.status(400).json({
          success: false,
          code: 'OTP_ALREADY_USED',
          error: 'This verification code has already been used or invalidated. Please request a new OTP.',
        });
        return;
      }
      res.status(400).json({
        success: false,
        code: 'OTP_NOT_FOUND',
        error: 'No active verification code was found. Please request a new OTP.',
      });
      return;
    }

    if (new Date(latestActive.expires_at).getTime() <= Date.now()) {
      await dataService.incrementOtpAttempts(latestActive.id, true);
      res.status(400).json({
        success: false,
        code: 'OTP_EXPIRED',
        error: 'Your verification code has expired. Please request a new 6-digit OTP.',
      });
      return;
    }

    if (Number(latestActive.attempts || 0) >= cfg.maxAttempts) {
      await dataService.incrementOtpAttempts(latestActive.id, true);
      res.status(429).json({
        success: false,
        code: 'OTP_MAX_ATTEMPTS',
        error: 'Maximum verification attempts exceeded. Please request a new 6-digit OTP.',
      });
      return;
    }

    const isMatch = verifyOtpHash(otp.trim(), latestActive.otp_hash);
    if (!isMatch) {
      const nextAttempts = Number(latestActive.attempts || 0) + 1;
      const reachedMax = nextAttempts >= cfg.maxAttempts;
      await dataService.incrementOtpAttempts(latestActive.id, reachedMax);

      if (reachedMax) {
        res.status(429).json({
          success: false,
          code: 'OTP_MAX_ATTEMPTS',
          attemptsRemaining: 0,
          error:
            'Maximum verification attempts exceeded. This OTP has been invalidated — please request a new code.',
        });
        return;
      }

      const remaining = cfg.maxAttempts - nextAttempts;
      res.status(400).json({
        success: false,
        code: 'OTP_INVALID',
        attemptsRemaining: remaining,
        error: `Incorrect verification code. You have ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      });
      return;
    }

    const verifiedUser = await dataService.consumeOtpAndVerifyEmail(latestActive.id, user.id);
    if (!verifiedUser) {
      res.status(400).json({
        success: false,
        code: 'OTP_ALREADY_USED',
        error: 'This verification code has already been used. Please sign in or request a new code.',
      });
      return;
    }

    const token = generateToken(verifiedUser);

    res.status(200).json({
      success: true,
      verified: true,
      message: 'Email verified successfully. Your ClassPulse student account is now active.',
      token,
      user: sanitizeUser(verifiedUser),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Email verification failed.' });
  }
}

/**
 * POST /api/auth/resend-otp
 * Enforces DB-backed resend cooldown (default 60s) & 15-minute quota,
 * atomically invalidates previous OTPs, and emails a freshly generated 6-digit OTP.
 */
export async function resendOtp(req, res) {
  try {
    const { email, purpose } = req.body || {};
    const targetPurpose = purpose === 'password_reset' ? 'password_reset' : 'email_verification';

    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      res.status(400).json({ success: false, error: 'A valid email address is required.' });
      return;
    }

    if (!isSmtpConfigured()) {
      res.status(424).json({
        success: false,
        code: 'SMTP_NOT_CONFIGURED',
        error: 'Email delivery service is not configured on this server.',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const cfg = getOtpConfig();
    const user = await dataService.findUserByEmail(normalizedEmail);

    if (targetPurpose === 'email_verification') {
      if (!user) {
        res.status(404).json({
          success: false,
          error: 'No pending registration found for this email address.',
        });
        return;
      }
      if (user.account_status === 'disabled') {
        res.status(403).json({
          success: false,
          code: 'ACCOUNT_DISABLED',
          error: 'This account has been disabled by the academic administration.',
        });
        return;
      }
      if (user.email_verified && user.account_status === 'active') {
        res.status(400).json({
          success: false,
          code: 'ALREADY_VERIFIED',
          error: 'This email address is already verified. Please sign in.',
        });
        return;
      }
    } else {
      // password_reset: avoid leaking whether an email exists
      if (!user || !user.email_verified || user.account_status !== 'active') {
        res.status(200).json({
          success: true,
          message:
            'If an active verified account exists for this email, a new 6-digit password reset code has been sent.',
          expiresInSeconds: cfg.expiryMinutes * 60,
          resendCooldownSeconds: cfg.cooldownSeconds,
        });
        return;
      }
    }

    const rate = await dataService.checkOtpSendRateLimit(
      user.id,
      targetPurpose,
      cfg.cooldownMs,
      cfg.maxSendsPer15Min
    );

    if (!rate.allowed) {
      res.status(429).json({
        success: false,
        code: rate.reason === 'cooldown' ? 'OTP_COOLDOWN' : 'OTP_QUOTA_EXCEEDED',
        retryAfterSeconds: rate.retryAfterSeconds,
        error:
          rate.reason === 'cooldown'
            ? `Please wait ${rate.retryAfterSeconds} second(s) before requesting another verification code.`
            : 'Too many OTP requests in the last 15 minutes. Please wait before trying again.',
      });
      return;
    }

    const otp = generateNumericOtp();
    const otp_hash = hashOtp(otp);
    const expires_at = new Date(Date.now() + cfg.expiryMs);

    await dataService.issueOtpForUser(user.id, targetPurpose, otp_hash, expires_at);

    if (targetPurpose === 'password_reset') {
      await sendPasswordResetOtpEmail({
        to: user.email,
        name: user.name,
        otp,
        expiresMinutes: cfg.expiryMinutes,
      });
    } else {
      await sendVerificationOtpEmail({
        to: user.email,
        name: user.name,
        otp,
        expiresMinutes: cfg.expiryMinutes,
      });
    }

    res.status(200).json({
      success: true,
      message:
        targetPurpose === 'password_reset'
          ? 'If an active verified account exists for this email, a new 6-digit password reset code has been sent.'
          : 'A new 6-digit verification code has been sent to your email. All previous codes have been invalidated.',
      expiresInSeconds: cfg.expiryMinutes * 60,
      resendCooldownSeconds: cfg.cooldownSeconds,
    });
  } catch (err) {
    const status = err.status && Number.isInteger(err.status) ? err.status : 502;
    res.status(status).json({
      success: false,
      code: err.code || undefined,
      error: err.message || 'Unable to resend verification email.',
    });
  }
}

/**
 * POST /api/auth/login
 * Authenticates verified, active accounts only. Blocks unverified and disabled accounts.
 */
export async function login(req, res) {
  try {
    const { email, password } = req.body || {};

    if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
      res.status(400).json({ success: false, error: 'Email and password are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      res.status(400).json({ success: false, error: 'Please provide a valid email address.' });
      return;
    }

    const user = await dataService.findUserByEmail(normalizedEmail);
    const hashToCompare = user && user.password_hash ? user.password_hash : DUMMY_PASSWORD_HASH;
    const passwordMatches = await bcrypt.compare(password, hashToCompare);

    if (!user || !passwordMatches) {
      res.status(401).json({
        success: false,
        error: 'Invalid email or password credentials.',
      });
      return;
    }

    if (user.account_status === 'disabled') {
      res.status(403).json({
        success: false,
        code: 'ACCOUNT_DISABLED',
        error: 'Your account has been disabled by the academic administration. Contact support for assistance.',
      });
      return;
    }

    if (!user.email_verified || user.account_status !== 'active') {
      res.status(403).json({
        success: false,
        code: 'EMAIL_NOT_VERIFIED',
        email: user.email,
        error:
          'Your email address has not been verified yet. Please enter the 6-digit OTP sent to your email before signing in.',
      });
      return;
    }

    const token = generateToken(user);

    res.status(200).json({
      success: true,
      message: 'Authentication successful.',
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Login failed.' });
  }
}

/**
 * POST /api/auth/forgot-password
 * Sends a real password-reset 6-digit OTP email for active verified accounts,
 * while returning an identical generic 200 message for unknown/unverified emails to prevent enumeration.
 */
export async function forgotPassword(req, res) {
  try {
    const { email } = req.body || {};

    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      res.status(400).json({ success: false, error: 'Please provide a valid email address.' });
      return;
    }

    if (!isSmtpConfigured()) {
      res.status(424).json({
        success: false,
        code: 'SMTP_NOT_CONFIGURED',
        error:
          'Password reset email service is not configured on this server. Please contact your administrator.',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const cfg = getOtpConfig();
    const genericResponse = {
      success: true,
      message:
        'If an active verified account exists for this email address, a 6-digit password reset code has been sent.',
      expiresInSeconds: cfg.expiryMinutes * 60,
      resendCooldownSeconds: cfg.cooldownSeconds,
    };

    const user = await dataService.findUserByEmail(normalizedEmail);
    if (!user || !user.email_verified || user.account_status !== 'active') {
      res.status(200).json(genericResponse);
      return;
    }

    const rate = await dataService.checkOtpSendRateLimit(
      user.id,
      'password_reset',
      cfg.cooldownMs,
      cfg.maxSendsPer15Min
    );
    if (!rate.allowed) {
      res.status(429).json({
        success: false,
        code: rate.reason === 'cooldown' ? 'OTP_COOLDOWN' : 'OTP_QUOTA_EXCEEDED',
        retryAfterSeconds: rate.retryAfterSeconds,
        error:
          rate.reason === 'cooldown'
            ? `Please wait ${rate.retryAfterSeconds} second(s) before requesting another reset code.`
            : 'Too many password reset attempts. Please try again later.',
      });
      return;
    }

    const otp = generateNumericOtp();
    const otp_hash = hashOtp(otp);
    const expires_at = new Date(Date.now() + cfg.expiryMs);

    await dataService.issueOtpForUser(user.id, 'password_reset', otp_hash, expires_at);

    await sendPasswordResetOtpEmail({
      to: user.email,
      name: user.name,
      otp,
      expiresMinutes: cfg.expiryMinutes,
    });

    res.status(200).json(genericResponse);
  } catch (err) {
    const status = err.status && Number.isInteger(err.status) ? err.status : 502;
    res.status(status).json({
      success: false,
      code: err.code || undefined,
      error: err.message || 'Unable to process password reset request.',
    });
  }
}

/**
 * POST /api/auth/reset-password
 * Verifies the password_reset 6-digit OTP, validates strong new password,
 * updates bcrypt hash, consumes OTP, and increments token_version to revoke all prior sessions immediately.
 */
export async function resetPassword(req, res) {
  try {
    const body = req.body || {};
    const { email, otp } = body;
    const newPassword = body.new_password !== undefined ? body.new_password : body.password;
    const confirmPassword =
      body.confirm_password !== undefined ? body.confirm_password : body.confirmPassword;

    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      res.status(400).json({ success: false, error: 'A valid email address is required.' });
      return;
    }

    if (!isSixDigitOtp(otp)) {
      res.status(400).json({
        success: false,
        code: 'OTP_FORMAT_INVALID',
        error: 'Please enter the exact 6-digit password reset code.',
      });
      return;
    }

    const passwordCheck = validateStrongPassword(newPassword);
    if (!passwordCheck.valid) {
      res.status(400).json({ success: false, error: passwordCheck.error });
      return;
    }

    if (confirmPassword !== undefined && confirmPassword !== newPassword) {
      res.status(400).json({
        success: false,
        error: 'New password and confirm password do not match.',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await dataService.findUserByEmail(normalizedEmail);
    if (!user || !user.email_verified || user.account_status !== 'active') {
      res.status(400).json({
        success: false,
        code: 'OTP_INVALID',
        error: 'Invalid email address or password reset code.',
      });
      return;
    }

    const cfg = getOtpConfig();
    const latestActive = await dataService.getLatestActiveOtp(user.id, 'password_reset');
    if (!latestActive) {
      res.status(400).json({
        success: false,
        code: 'OTP_ALREADY_USED',
        error: 'Reset code is invalid, already used, or expired. Please request a new code.',
      });
      return;
    }

    if (new Date(latestActive.expires_at).getTime() <= Date.now()) {
      await dataService.incrementOtpAttempts(latestActive.id, true);
      res.status(400).json({
        success: false,
        code: 'OTP_EXPIRED',
        error: 'Your password reset code has expired. Please request a new code.',
      });
      return;
    }

    if (Number(latestActive.attempts || 0) >= cfg.maxAttempts) {
      await dataService.incrementOtpAttempts(latestActive.id, true);
      res.status(429).json({
        success: false,
        code: 'OTP_MAX_ATTEMPTS',
        error: 'Maximum reset attempts exceeded. Please request a new password reset code.',
      });
      return;
    }

    const isMatch = verifyOtpHash(otp.trim(), latestActive.otp_hash);
    if (!isMatch) {
      const nextAttempts = Number(latestActive.attempts || 0) + 1;
      const reachedMax = nextAttempts >= cfg.maxAttempts;
      await dataService.incrementOtpAttempts(latestActive.id, reachedMax);

      if (reachedMax) {
        res.status(429).json({
          success: false,
          code: 'OTP_MAX_ATTEMPTS',
          error: 'Maximum reset attempts exceeded. This code has been invalidated — please request a new one.',
        });
        return;
      }

      const remaining = cfg.maxAttempts - nextAttempts;
      res.status(400).json({
        success: false,
        code: 'OTP_INVALID',
        attemptsRemaining: remaining,
        error: `Incorrect reset code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      });
      return;
    }

    const newPasswordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    const updatedUser = await dataService.consumeOtpAndResetPassword(
      latestActive.id,
      user.id,
      newPasswordHash
    );
    if (!updatedUser) {
      res.status(400).json({
        success: false,
        code: 'OTP_ALREADY_USED',
        error: 'This password reset code has already been consumed.',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message:
        'Your password has been updated and all previous sessions have been revoked. Please sign in with your new password.',
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Password reset failed.' });
  }
}

/**
 * POST /api/auth/faculty/invite (Faculty authenticated)
 * Creates a single-use cryptographic invitation link for authorized faculty onboarding.
 */
export async function inviteFaculty(req, res) {
  try {
    const { name, email, department, roll_no } = req.body || {};

    if (!name || typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
      res.status(400).json({ success: false, error: 'Faculty full name is required (2–100 characters).' });
      return;
    }

    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim()) || email.trim().length > 150) {
      res.status(400).json({ success: false, error: 'A valid institutional faculty email is required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await dataService.findUserByEmail(normalizedEmail);
    if (existing) {
      res.status(409).json({
        success: false,
        error: `An account with email '${normalizedEmail}' already exists.`,
      });
      return;
    }

    if (!isSmtpConfigured()) {
      res.status(424).json({
        success: false,
        code: 'SMTP_NOT_CONFIGURED',
        error: 'SMTP email service must be configured to send faculty invitations.',
      });
      return;
    }

    const { rawToken, tokenHash } = generateSecureInviteToken();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const invitation = await dataService.createFacultyInvitation({
      email: normalizedEmail,
      name: name.trim(),
      department:
        typeof department === 'string' && department.trim()
          ? department.trim().slice(0, 150)
          : 'Computer Science & Engineering',
      roll_no: typeof roll_no === 'string' && roll_no.trim() ? roll_no.trim().slice(0, 50) : null,
      token_hash: tokenHash,
      invited_by: req.user.id,
      expires_at: expiresAt,
    });

    const inviteUrl = `${getAppBaseUrl(req)}/login?invite=${encodeURIComponent(rawToken)}`;
    await sendFacultyInviteEmail({
      to: normalizedEmail,
      name: invitation.name,
      inviteUrl,
      expiresHours: 24,
    });

    res.status(201).json({
      success: true,
      message: `Single-use faculty invitation sent to ${normalizedEmail}.`,
      invitation: {
        id: invitation.id,
        email: invitation.email,
        name: invitation.name,
        department: invitation.department,
        expires_at: invitation.expires_at,
      },
    });
  } catch (err) {
    const status = err.status && Number.isInteger(err.status) ? err.status : 500;
    res.status(status).json({
      success: false,
      code: err.code || undefined,
      error: err.message || 'Failed to send faculty invitation.',
    });
  }
}

/**
 * POST /api/auth/faculty/accept-invite
 * Redeems a single-use faculty invitation token, sets a strong password, and activates the faculty account.
 */
export async function acceptFacultyInvite(req, res) {
  try {
    const body = req.body || {};
    const { token, password } = body;
    const confirmPassword =
      body.confirm_password !== undefined ? body.confirm_password : body.confirmPassword;

    if (!token || typeof token !== 'string' || token.trim().length < 32) {
      res.status(400).json({ success: false, error: 'A valid faculty invitation token is required.' });
      return;
    }

    const passwordCheck = validateStrongPassword(password);
    if (!passwordCheck.valid) {
      res.status(400).json({ success: false, error: passwordCheck.error });
      return;
    }

    if (confirmPassword !== undefined && confirmPassword !== password) {
      res.status(400).json({ success: false, error: 'Password and confirm password do not match.' });
      return;
    }

    const tokenHash = hashInviteToken(token.trim());
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const faculty = await dataService.acceptFacultyInvitation({
      token_hash: tokenHash,
      password_hash: passwordHash,
    });

    const jwtToken = generateToken(faculty);

    res.status(201).json({
      success: true,
      message: 'Faculty account verified and activated successfully.',
      token: jwtToken,
      user: sanitizeUser(faculty),
    });
  } catch (err) {
    const status = err.status && Number.isInteger(err.status) ? err.status : 500;
    res.status(status).json({
      success: false,
      error: err.message || 'Failed to activate faculty invitation.',
    });
  }
}

/**
 * PATCH /api/auth/admin/users/:id/status (Faculty authenticated)
 * Authorized account lifecycle control: verify/activate or disable an account (revoking sessions on disable).
 */
export async function adminUpdateUserStatus(req, res) {
  try {
    const targetId = parseInt(req.params.id, 10);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid user ID.' });
      return;
    }

    const { account_status, email_verified } = req.body || {};
    const validStatuses = ['active', 'pending_verification', 'disabled'];
    if (account_status !== undefined && !validStatuses.includes(account_status)) {
      res.status(400).json({
        success: false,
        error: "account_status must be 'active', 'pending_verification', or 'disabled'.",
      });
      return;
    }

    if (email_verified !== undefined && typeof email_verified !== 'boolean') {
      res.status(400).json({ success: false, error: 'email_verified must be a boolean.' });
      return;
    }

    if (targetId === req.user.id && account_status === 'disabled') {
      res.status(400).json({ success: false, error: 'You cannot disable your own active account.' });
      return;
    }

    const updated = await dataService.setUserAccountStatus(targetId, {
      account_status,
      email_verified,
    });

    if (!updated) {
      res.status(404).json({ success: false, error: 'User account not found.' });
      return;
    }

    res.status(200).json({
      success: true,
      message: `Account status updated to '${updated.account_status}'.`,
      user: sanitizeUser(updated),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to update account status.' });
  }
}

/**
 * POST /api/auth/smtp/verify (Faculty authenticated)
 * Safe SMTP connectivity & authentication verification — never returns or logs credentials.
 */
export async function verifySmtpHealth(_req, res) {
  try {
    const result = await verifySmtpConnection();
    const status = result.ok ? 200 : 424;
    res.status(status).json({
      success: result.ok,
      ...result,
    });
  } catch (err) {
    res.status(424).json({
      success: false,
      ok: false,
      error: err.message || 'SMTP verification failed.',
    });
  }
}

/**
 * POST /api/auth/smtp/test-email (Faculty authenticated)
 * Sends a real non-OTP diagnostic email via configured SMTP to confirm end-to-end inbox delivery.
 */
export async function sendSmtpTestEmail(req, res) {
  try {
    const rawTo = req.body && typeof req.body.to === 'string' && req.body.to.trim()
      ? req.body.to.trim().toLowerCase()
      : req.user.email;

    if (!EMAIL_REGEX.test(rawTo) || rawTo.length > 150) {
      res.status(400).json({ success: false, error: 'Please provide a valid recipient email address.' });
      return;
    }

    const result = await sendSmtpDiagnosticTestEmail({
      to: rawTo,
      requestedByName: req.user.name,
    });

    res.status(200).json({
      success: true,
      sent: true,
      to: rawTo,
      messageId: result.messageId,
      timestamp: result.timestamp,
      message: `Real SMTP test email delivered to ${rawTo}.`,
    });
  } catch (err) {
    const status = err.status && Number.isInteger(err.status) ? err.status : 424;
    res.status(status).json({
      success: false,
      code: err.code || 'SMTP_DELIVERY_FAILED',
      error: err.message || 'Failed to deliver SMTP test email.',
    });
  }
}

export async function logout(req, res) {
  try {
    if (req.token) {
      revokeToken(req.token);
    }
    res.status(200).json({
      success: true,
      message: 'Signed out successfully. Session token has been revoked.',
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Logout failed.' });
  }
}

export async function getMe(req, res) {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: 'Unauthorized.' });
      return;
    }

    const user = await dataService.findUserById(req.user.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User record not found.' });
      return;
    }

    res.status(200).json({
      success: true,
      user: sanitizeUser(user),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to load profile.' });
  }
}

export async function updateProfile(req, res) {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'Unauthorized.' });
    return;
  }

  try {
    const { name, department, roll_no } = req.body || {};

    if (name !== undefined && (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100)) {
      res.status(400).json({ success: false, error: 'Full name must be between 2 and 100 characters.' });
      return;
    }
    if (department !== undefined && (typeof department !== 'string' || department.trim().length > 150)) {
      res.status(400).json({ success: false, error: 'Department must be 150 characters or fewer.' });
      return;
    }
    if (roll_no !== undefined && (typeof roll_no !== 'string' || roll_no.trim().length > 50)) {
      res.status(400).json({ success: false, error: 'Roll / Faculty ID must be 50 characters or fewer.' });
      return;
    }

    const updated = await dataService.updateUserProfile(req.user.id, {
      name,
      department,
      roll_no,
    });

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      user: sanitizeUser(updated),
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}

const DEMO_ACCOUNTS = {
  teacher: 'rajesh.sharma@college.edu',
  teacher2: 'ananya.iyer@college.edu',
  student1: 'priya.patel@student.edu',
  student: 'priya.patel@student.edu',
  student2: 'rahul.verma@student.edu',
};

export async function demoLogin(req, res) {
  try {
    if (process.env.DEMO_MODE === 'false') {
      res.status(403).json({
        success: false,
        error: 'Academic demonstration login is disabled in this environment.',
      });
      return;
    }

    const { userType } = req.body || {};
    const normalizedType = typeof userType === 'string' ? userType.trim().toLowerCase() : '';
    const targetEmail = DEMO_ACCOUNTS[normalizedType];

    if (!targetEmail) {
      res.status(400).json({
        success: false,
        error: 'Invalid demonstration account selection.',
      });
      return;
    }

    const user = await dataService.findUserByEmail(targetEmail);
    if (!user) {
      res.status(404).json({ success: false, error: 'Demonstration account not found.' });
      return;
    }

    if (user.account_status === 'disabled' || !user.email_verified) {
      res.status(403).json({ success: false, error: 'Demonstration account is not active.' });
      return;
    }

    const token = generateToken(user);

    res.status(200).json({
      success: true,
      message: `Authenticated as ${user.name} (${user.role}).`,
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Demo authentication failed.' });
  }
}
