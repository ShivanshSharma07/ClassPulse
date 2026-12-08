/**
 * ClassPulse — Cryptographic OTP, Invitation Token & Credential Validation Service
 * Uses Node.js CSPRNG (crypto.randomInt / crypto.randomBytes), salted HMAC-SHA256 hashing,
 * and constant-time comparison (crypto.timingSafeEqual). Never logs plaintext OTPs or tokens.
 */

import crypto from 'crypto';

const EPHEMERAL_OTP_SECRET = crypto.randomBytes(32).toString('hex');

function getOtpSigningKey() {
  const configured = process.env.OTP_SECRET || process.env.JWT_SECRET;
  if (configured && configured.trim().length >= 16) {
    return configured.trim();
  }
  return EPHEMERAL_OTP_SECRET;
}

export function getOtpConfig() {
  const expiryMinutes = Math.max(1, parseInt(process.env.OTP_EXPIRY_MINUTES || '5', 10) || 5);
  const expirySecondsOverride = parseInt(process.env.OTP_EXPIRY_SECONDS || '0', 10);
  const expiryMs =
    expirySecondsOverride > 0 ? expirySecondsOverride * 1000 : expiryMinutes * 60 * 1000;
  const cooldownSeconds = Math.max(
    1,
    parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS || '60', 10) || 60
  );
  const maxAttempts = Math.max(1, parseInt(process.env.OTP_MAX_ATTEMPTS || '5', 10) || 5);
  const maxSendsPer15Min = Math.max(
    1,
    parseInt(process.env.OTP_MAX_SENDS_PER_15M || '5', 10) || 5
  );
  return {
    expiryMinutes,
    expiryMs,
    cooldownSeconds,
    cooldownMs: cooldownSeconds * 1000,
    maxAttempts,
    maxSendsPer15Min,
  };
}

/**
 * Generates a cryptographically secure, uniformly distributed 6-digit numeric OTP.
 */
export function generateNumericOtp() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

/**
 * Hashes an OTP with a unique 16-byte random salt and server-side HMAC-SHA256 key.
 * Format: "<saltHex>:<hmacHex>"
 */
export function hashOtp(otp) {
  const normalized = String(otp).trim();
  const salt = crypto.randomBytes(16).toString('hex');
  const hmac = crypto
    .createHmac('sha256', getOtpSigningKey())
    .update(`${salt}:${normalized}`)
    .digest('hex');
  return `${salt}:${hmac}`;
}

/**
 * Verifies a candidate OTP against a stored salted HMAC hash using constant-time comparison.
 */
export function verifyOtpHash(candidateOtp, storedHash) {
  if (
    typeof candidateOtp !== 'string' ||
    typeof storedHash !== 'string' ||
    !storedHash.includes(':')
  ) {
    return false;
  }
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex || expectedHex.length !== 64) {
    return false;
  }
  const computedHex = crypto
    .createHmac('sha256', getOtpSigningKey())
    .update(`${salt}:${candidateOtp.trim()}`)
    .digest('hex');

  try {
    const a = Buffer.from(computedHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * Generates a single-use cryptographic invitation token and its deterministic SHA-256 hash
 * (lookup-friendly while never storing plaintext tokens in MySQL).
 */
export function generateSecureInviteToken() {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashInviteToken(rawToken);
  return { rawToken, tokenHash };
}

export function hashInviteToken(rawToken) {
  return crypto
    .createHmac('sha256', getOtpSigningKey())
    .update(`invite:${String(rawToken || '').trim()}`)
    .digest('hex');
}

export function verifyInviteTokenHash(rawToken, storedHash) {
  if (typeof rawToken !== 'string' || typeof storedHash !== 'string' || storedHash.length !== 64) {
    return false;
  }
  const computed = hashInviteToken(rawToken);
  try {
    const a = Buffer.from(computed, 'hex');
    const b = Buffer.from(storedHash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * Strong Password Policy:
 * - 8 to 128 characters
 * - At least 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special character
 */
export function validateStrongPassword(password) {
  if (typeof password !== 'string') {
    return { valid: false, error: 'Password is required.' };
  }
  if (password.length < 8 || password.length > 128) {
    return { valid: false, error: 'Password must be between 8 and 128 characters long.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, error: 'Password must include at least one uppercase letter (A–Z).' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, error: 'Password must include at least one lowercase letter (a–z).' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, error: 'Password must include at least one numeric digit (0–9).' };
  }
  if (!/[^A-Za-z0-9\s]/.test(password)) {
    return {
      valid: false,
      error: 'Password must include at least one special character (e.g. @, #, $, !, %, &).',
    };
  }
  return { valid: true };
}

/**
 * Institutional Roll Number Validation:
 * - Required for student registration
 * - 3 to 50 characters, alphanumeric plus hyphen/slash/underscore
 */
export function validateRollNumber(rollNo) {
  if (typeof rollNo !== 'string' || !rollNo.trim()) {
    return { valid: false, error: 'Student roll number is required (e.g. 21BCSE150).' };
  }
  const cleaned = rollNo.trim();
  if (cleaned.length < 3 || cleaned.length > 50) {
    return { valid: false, error: 'Student roll number must be between 3 and 50 characters.' };
  }
  if (!/^[A-Za-z0-9/_-]+$/.test(cleaned)) {
    return {
      valid: false,
      error: 'Roll number may only contain letters, numbers, hyphens (-), slashes (/), or underscores (_).',
    };
  }
  return { valid: true, value: cleaned.toUpperCase() };
}

export function isSixDigitOtp(otp) {
  return typeof otp === 'string' && /^\d{6}$/.test(otp.trim());
}
