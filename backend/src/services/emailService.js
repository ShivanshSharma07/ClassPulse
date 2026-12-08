/**
 * ClassPulse — Production Nodemailer SMTP Email Delivery Service
 * Sends real branded HTML + plain-text emails via configurable SMTP environment variables.
 * Never hardcodes credentials, never logs OTPs or passwords, and never simulates delivery.
 */

import nodemailer from 'nodemailer';

let cachedTransporter = null;
let cachedSignature = '';

const REQUIRED_SMTP_VARS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM_EMAIL'];

function escapeHtmlEmail(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || '').trim();
  const portRaw = (process.env.SMTP_PORT || '').trim();
  const parsedPort = portRaw ? parseInt(portRaw, 10) : 587;
  const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 0;
  const secureRaw = (process.env.SMTP_SECURE || '').trim().toLowerCase();
  const secure =
    secureRaw === 'true' || secureRaw === '1'
      ? true
      : secureRaw === 'false' || secureRaw === '0'
        ? false
        : port === 465;
  const user = (process.env.SMTP_USER || '').trim();
  const rawPass = (process.env.SMTP_PASSWORD || '').trim();
  // Gmail App Passwords are often copied in 4x4 space-separated groups ("xxxx xxxx xxxx xxxx").
  // Normalize spaces only for Gmail SMTP hosts while keeping non-Gmail passwords untouched.
  const pass = host.toLowerCase() === 'smtp.gmail.com' ? rawPass.replace(/\s+/g, '') : rawPass;
  const fromEmail = (process.env.SMTP_FROM_EMAIL || user || '').trim();
  const fromName = (process.env.SMTP_FROM_NAME || 'ClassPulse').trim();

  return {
    host,
    port,
    portProvided: Boolean(portRaw),
    secure,
    secureProvided: Boolean(secureRaw),
    user,
    pass,
    fromEmail,
    fromName,
  };
}

export function validateSmtpConfig() {
  const cfg = getSmtpConfig();
  const missingVariables = [];
  const warnings = [];

  if (!cfg.host) missingVariables.push('SMTP_HOST');
  if (!cfg.portProvided && !cfg.host) {
    missingVariables.push('SMTP_PORT');
  } else if (!cfg.port) {
    warnings.push('SMTP_PORT must be a valid TCP port number (recommended: 587 for STARTTLS or 465 for SSL/TLS).');
  }
  if (!cfg.user) missingVariables.push('SMTP_USER');
  if (!cfg.pass) missingVariables.push('SMTP_PASSWORD');
  if (!cfg.fromEmail) missingVariables.push('SMTP_FROM_EMAIL');

  if (cfg.port === 25) {
    warnings.push(
      'SMTP_PORT=25 is blocked on most cloud platforms (including Google Cloud Run). Use port 587 (SMTP_SECURE=false) or port 465 (SMTP_SECURE=true).'
    );
  }
  if (cfg.port === 465 && !cfg.secure) {
    warnings.push('SMTP_PORT=465 normally requires SMTP_SECURE=true (implicit TLS).');
  }
  if (cfg.port === 587 && cfg.secure) {
    warnings.push('SMTP_PORT=587 normally requires SMTP_SECURE=false (STARTTLS upgrade).');
  }
  if (cfg.host.toLowerCase() === 'smtp.gmail.com' && cfg.pass && cfg.pass.length !== 16) {
    warnings.push(
      'Gmail SMTP requires a 16-character Google App Password (normal Gmail account passwords are rejected by Google).'
    );
  }

  const configured = Boolean(cfg.host && cfg.port > 0 && cfg.user && cfg.pass && cfg.fromEmail);

  return {
    configured,
    missingVariables,
    warnings,
    requiredVariables: [...REQUIRED_SMTP_VARS, 'SMTP_SECURE', 'SMTP_FROM_NAME'],
    port: configured ? cfg.port : null,
    secure: configured ? cfg.secure : null,
    fromName: cfg.fromName,
  };
}

export function isSmtpConfigured() {
  return validateSmtpConfig().configured;
}

export function getSmtpStatus() {
  const validation = validateSmtpConfig();
  return {
    configured: validation.configured,
    fromName: validation.fromName,
    port: validation.port,
    secure: validation.secure,
    missingVariables: validation.configured ? [] : validation.missingVariables,
    warnings: validation.warnings,
    // Never expose SMTP_HOST, SMTP_USER, SMTP_PASSWORD, or raw credentials in health responses
  };
}

function getTransporter() {
  const cfg = getSmtpConfig();
  const validation = validateSmtpConfig();
  if (!validation.configured) {
    const err = new Error(
      `Email delivery service is not configured. Missing environment variables: ${validation.missingVariables.join(', ')}.`
    );
    err.status = 424;
    err.code = 'SMTP_NOT_CONFIGURED';
    throw err;
  }

  const signature = `${cfg.host}|${cfg.port}|${cfg.secure}|${cfg.user}|${cfg.pass.length}`;
  if (cachedTransporter && cachedSignature === signature) {
    return { transporter: cachedTransporter, cfg };
  }

  cachedTransporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    // Allow self-signed cert only when explicitly targeting loopback test server
    tls:
      cfg.host === '127.0.0.1' || cfg.host === 'localhost'
        ? { rejectUnauthorized: false }
        : { minVersion: 'TLSv1.2' },
  });
  cachedSignature = signature;

  return { transporter: cachedTransporter, cfg };
}

function sanitizeSmtpError(err) {
  if (!err) return 'SMTP connectivity check failed.';
  const code = err.code || err.responseCode || '';
  if (err.responseCode === 535 || /535|Invalid login|Username and Password not accepted/i.test(err.message || '')) {
    return 'SMTP authentication rejected (535). For Gmail, ensure 2-Step Verification is enabled and SMTP_PASSWORD is a 16-character Google App Password.';
  }
  if (code === 'ETIMEDOUT' || code === 'ECONNREFUSED' || code === 'EHOSTUNREACH') {
    return `Unable to reach SMTP server (${code}). Verify SMTP_HOST and use port 587 (SMTP_SECURE=false) or 465 (SMTP_SECURE=true).`;
  }
  if (code === 'ESOCKET' || /wrong version number|SSL routines/i.test(err.message || '')) {
    return 'TLS/SSL handshake mismatch. Use SMTP_SECURE=false for port 587 (STARTTLS) or SMTP_SECURE=true for port 465 (SSL/TLS).';
  }
  return `SMTP error${code ? ` (${code})` : ''}: verify host, port, TLS mode, and credentials.`;
}

export async function verifySmtpConnection() {
  const validation = validateSmtpConfig();
  if (!validation.configured) {
    return {
      ok: false,
      configured: false,
      missingVariables: validation.missingVariables,
      warnings: validation.warnings,
      error: `SMTP environment variables are not configured (${validation.missingVariables.join(', ')}).`,
    };
  }
  const startedAt = Date.now();
  try {
    const { transporter } = getTransporter();
    await transporter.verify();
    return {
      ok: true,
      configured: true,
      port: validation.port,
      secure: validation.secure,
      fromName: validation.fromName,
      warnings: validation.warnings,
      latencyMs: Date.now() - startedAt,
      message: 'SMTP server connection and authentication verified successfully.',
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      port: validation.port,
      secure: validation.secure,
      warnings: validation.warnings,
      latencyMs: Date.now() - startedAt,
      error: sanitizeSmtpError(err),
    };
  }
}

/**
 * Runs at server startup to log clear, credential-safe SMTP readiness diagnostics.
 */
export async function logSmtpStartupValidation() {
  const validation = validateSmtpConfig();
  if (!validation.configured) {
    console.warn(
      `[ClassPulse Email] SMTP NOT CONFIGURED — missing env vars: ${validation.missingVariables.join(', ')}. ` +
        'Registration OTP and password reset emails will return HTTP 424 (SMTP_NOT_CONFIGURED) until configured.'
    );
    return { ok: false, configured: false, missingVariables: validation.missingVariables };
  }

  for (const warn of validation.warnings) {
    console.warn(`[ClassPulse Email] Config Warning: ${warn}`);
  }

  console.log(
    `[ClassPulse Email] SMTP configured (port=${validation.port}, secure=${validation.secure}, fromName="${validation.fromName}"). Verifying connectivity...`
  );
  const check = await verifySmtpConnection();
  if (check.ok) {
    console.log(`[ClassPulse Email] SMTP connectivity verified in ${check.latencyMs}ms.`);
  } else {
    console.error(`[ClassPulse Email] SMTP connectivity verification failed: ${check.error}`);
  }
  return check;
}

function buildBrandedOtpHtml({ heading, greetingName, introText, otp, expiresMinutes, securityNote }) {
  const safeName = escapeHtmlEmail(greetingName || 'Student');
  const safeHeading = escapeHtmlEmail(heading);
  const safeIntro = escapeHtmlEmail(introText);
  const safeOtp = escapeHtmlEmail(otp);
  const safeSecurity = escapeHtmlEmail(securityNote);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeHeading} – ClassPulse</title>
</head>
<body style="margin:0;padding:0;background-color:#0b1120;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e2e8f0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0b1120;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#111827;border:1px solid #1e293b;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px;background:linear-gradient(135deg,#1e1b4b 0%,#312e81 55%,#1e3a8a 100%);border-bottom:1px solid #334155;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="width:40px;height:40px;border-radius:10px;background-color:#4f46e5;color:#ffffff;font-weight:800;font-size:16px;text-align:center;vertical-align:middle;">CP</td>
                  <td style="padding-left:12px;">
                    <div style="font-size:20px;font-weight:800;color:#ffffff;letter-spacing:-0.02em;">ClassPulse</div>
                    <div style="font-size:12px;color:#c7d2fe;">Real-Time Classroom Engagement &amp; Learning Analytics</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;color:#ffffff;">${safeHeading}</h1>
              <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#cbd5e1;">
                Hello <strong style="color:#ffffff;">${safeName}</strong>,
              </p>
              <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#cbd5e1;">
                ${safeIntro}
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;">
                <tr>
                  <td align="center" style="background-color:#0f172a;border:1px solid #4f46e5;border-radius:12px;padding:24px 16px;">
                    <div style="font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#a5b4fc;margin-bottom:10px;">
                      One-Time Verification Code
                    </div>
                    <div style="font-family:'Courier New',Courier,monospace;font-size:36px;font-weight:800;letter-spacing:10px;color:#ffffff;line-height:1.2;">
                      ${safeOtp}
                    </div>
                    <div style="font-size:13px;color:#94a3b8;margin-top:12px;">
                      Expires in <strong style="color:#34d399;">${expiresMinutes} minutes</strong> &middot; Single-use only
                    </div>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.35);border-radius:10px;margin-bottom:20px;">
                <tr>
                  <td style="padding:14px 16px;font-size:13px;line-height:1.55;color:#fde68a;">
                    <strong>Security Warning:</strong> ${safeSecurity}
                  </td>
                </tr>
              </table>
              <p style="margin:0;font-size:13px;line-height:1.55;color:#94a3b8;">
                If you did not initiate this request on ClassPulse, you may safely ignore this email and no changes will be made to your account.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background-color:#0f172a;border-top:1px solid #1e293b;text-align:center;">
              <p style="margin:0;font-size:12px;color:#64748b;">
                &copy; ${new Date().getFullYear()} ClassPulse Academic Platform. Automated security notification — please do not reply.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendVerificationOtpEmail({ to, name, otp, expiresMinutes = 5 }) {
  const { transporter, cfg } = getTransporter();
  const subject = 'Verify your email address – ClassPulse';
  const html = buildBrandedOtpHtml({
    heading: 'Verify Your Email Address',
    greetingName: name,
    introText:
      'Thank you for registering on ClassPulse. Enter the 6-digit verification code below to confirm ownership of your university email address and activate your student account.',
    otp,
    expiresMinutes,
    securityNote:
      'Never share this OTP with anyone. ClassPulse faculty and administrators will never ask for your verification code or password.',
  });
  const text = [
    `Hello ${name || 'Student'},`,
    '',
    'Thank you for registering on ClassPulse.',
    `Your 6-digit verification code is: ${otp}`,
    `This code expires in ${expiresMinutes} minutes and can only be used once.`,
    '',
    'Security Warning: Never share this OTP with anyone. ClassPulse staff will never ask for your verification code.',
    '',
    '— ClassPulse Academic Platform',
  ].join('\n');

  try {
    const info = await transporter.sendMail({
      from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
      to,
      subject,
      text,
      html,
    });
    return { sent: true, messageId: info.messageId || null };
  } catch (err) {
    const mailErr = new Error(sanitizeSmtpError(err));
    mailErr.status = 424;
    mailErr.code = 'SMTP_DELIVERY_FAILED';
    throw mailErr;
  }
}

export async function sendPasswordResetOtpEmail({ to, name, otp, expiresMinutes = 5 }) {
  const { transporter, cfg } = getTransporter();
  const subject = 'Reset your password – ClassPulse';
  const html = buildBrandedOtpHtml({
    heading: 'Password Reset Verification',
    greetingName: name,
    introText:
      'We received a request to reset the password for your ClassPulse account. Enter the 6-digit security code below to choose a new password.',
    otp,
    expiresMinutes,
    securityNote:
      'Never share this reset code with anyone. Once your password is updated, all previously active sessions will be signed out automatically.',
  });
  const text = [
    `Hello ${name || 'User'},`,
    '',
    'We received a request to reset your ClassPulse account password.',
    `Your 6-digit password reset code is: ${otp}`,
    `This code expires in ${expiresMinutes} minutes and can only be used once.`,
    '',
    'Security Warning: Never share this code with anyone. If you did not request a password reset, ignore this message.',
    '',
    '— ClassPulse Academic Platform',
  ].join('\n');

  try {
    const info = await transporter.sendMail({
      from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
      to,
      subject,
      text,
      html,
    });
    return { sent: true, messageId: info.messageId || null };
  } catch (err) {
    const mailErr = new Error(sanitizeSmtpError(err));
    mailErr.status = 424;
    mailErr.code = 'SMTP_DELIVERY_FAILED';
    throw mailErr;
  }
}

export async function sendFacultyInviteEmail({ to, name, inviteUrl, expiresHours = 24 }) {
  const { transporter, cfg } = getTransporter();
  const safeName = escapeHtmlEmail(name || 'Faculty Member');
  const safeUrl = escapeHtmlEmail(inviteUrl);
  const subject = 'Faculty Account Invitation – ClassPulse';

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#0b1120;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e2e8f0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0b1120;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#111827;border:1px solid #1e293b;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px;background:linear-gradient(135deg,#1e1b4b 0%,#312e81 60%,#1e3a8a 100%);">
              <div style="font-size:20px;font-weight:800;color:#ffffff;">ClassPulse Faculty Onboarding</div>
              <div style="font-size:12px;color:#c7d2fe;margin-top:4px;">Authorized Institutional Account Provisioning</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 16px 0;font-size:15px;color:#cbd5e1;">Hello <strong style="color:#ffffff;">${safeName}</strong>,</p>
              <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#cbd5e1;">
                You have been invited to activate a verified Faculty account on ClassPulse. Click the button below to verify your email address and set your account password.
              </p>
              <div style="text-align:center;margin:24px 0;">
                <a href="${safeUrl}" style="display:inline-block;padding:13px 26px;background-color:#4f46e5;color:#ffffff;text-decoration:none;font-weight:700;border-radius:10px;font-size:14px;">Activate Faculty Account</a>
              </div>
              <p style="margin:0 0 12px 0;font-size:13px;color:#94a3b8;">
                This single-use invitation expires in <strong>${expiresHours} hours</strong>. Never forward this link to anyone else.
              </p>
              <p style="margin:0;font-size:12px;color:#64748b;word-break:break-all;">Direct link: ${safeUrl}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Hello ${name || 'Faculty Member'},`,
    '',
    'You have been invited to activate a verified Faculty account on ClassPulse.',
    `Activate your account and set your password using this single-use link (valid for ${expiresHours} hours):`,
    inviteUrl,
    '',
    'Security Warning: Do not share this invitation link.',
  ].join('\n');

  try {
    const info = await transporter.sendMail({
      from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
      to,
      subject,
      text,
      html,
    });
    return { sent: true, messageId: info.messageId || null };
  } catch (err) {
    const mailErr = new Error(sanitizeSmtpError(err));
    mailErr.status = 424;
    mailErr.code = 'SMTP_DELIVERY_FAILED';
    throw mailErr;
  }
}

/**
 * Sends a safe non-OTP diagnostic test email to confirm real end-to-end SMTP delivery.
 * Never includes credentials, tokens, or secrets.
 */
export async function sendSmtpDiagnosticTestEmail({ to, requestedByName }) {
  const { transporter, cfg } = getTransporter();
  const timestamp = new Date().toISOString();
  const safeRequester = escapeHtmlEmail(requestedByName || 'ClassPulse Administrator');
  const subject = 'SMTP Delivery Test – ClassPulse';

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#0b1120;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e2e8f0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0b1120;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#111827;border:1px solid #1e293b;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:24px 32px;background:linear-gradient(135deg,#064e3b 0%,#065f46 100%);">
              <div style="font-size:20px;font-weight:800;color:#ffffff;">ClassPulse SMTP Verification</div>
              <div style="font-size:12px;color:#a7f3d0;margin-top:4px;">Real Email Delivery Confirmed</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <p style="margin:0 0 14px 0;font-size:15px;color:#cbd5e1;">
                This diagnostic test email confirms that your ClassPulse backend successfully connected to your configured SMTP server and delivered a real email.
              </p>
              <p style="margin:0 0 10px 0;font-size:13px;color:#94a3b8;">
                <strong>Triggered by:</strong> ${safeRequester}<br>
                <strong>Timestamp (UTC):</strong> ${escapeHtmlEmail(timestamp)}
              </p>
              <p style="margin:16px 0 0 0;font-size:13px;color:#34d399;">
                Student email OTP verification and password reset delivery are now operational.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    'ClassPulse SMTP Verification',
    '',
    'This diagnostic test email confirms that your ClassPulse backend successfully connected to your configured SMTP server and delivered a real email.',
    `Triggered by: ${requestedByName || 'ClassPulse Administrator'}`,
    `Timestamp (UTC): ${timestamp}`,
    '',
    'Student email OTP verification and password reset delivery are now operational.',
  ].join('\n');

  try {
    const info = await transporter.sendMail({
      from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
      to,
      subject,
      text,
      html,
    });
    return {
      sent: true,
      messageId: info.messageId || null,
      acceptedCount: Array.isArray(info.accepted) ? info.accepted.length : 1,
      timestamp,
    };
  } catch (err) {
    const mailErr = new Error(sanitizeSmtpError(err));
    mailErr.status = 424;
    mailErr.code = 'SMTP_DELIVERY_FAILED';
    throw mailErr;
  }
}
