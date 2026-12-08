/**
 * ClassPulse — End-to-End Secure Email OTP Verification, Password Reset & Faculty Invite Test Suite
 *
 * Runs a REAL local RFC-5321 TCP SMTP server (node:net) + isolated ClassPulse Express server
 * so Nodemailer executes a genuine SMTP AUTH + DATA exchange and delivers real branded HTML emails.
 * Captures server stdout/stderr to assert ZERO plaintext OTP or invitation token leakage.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close((err) => (err ? reject(err) : resolve(addr.port)));
    });
    srv.on('error', reject);
  });
}

function decodeQuotedPrintable(str) {
  return String(str || '')
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9A-Fa-f]{2})/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function decodeMimeHeader(str) {
  return String(str || '').replace(/=\?UTF-8\?([QB])\?([^?]+)\?=/gi, (_m, enc, body) => {
    if (enc.toUpperCase() === 'B') {
      return Buffer.from(body, 'base64').toString('utf8');
    }
    const bytes = [];
    const normalized = body.replace(/_/g, ' ');
    for (let i = 0; i < normalized.length; i++) {
      if (normalized[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(normalized.slice(i + 1, i + 3))) {
        bytes.push(parseInt(normalized.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        bytes.push(normalized.charCodeAt(i));
      }
    }
    return Buffer.from(bytes).toString('utf8');
  });
}

/**
 * Minimal RFC-5321 TCP SMTP server that accepts Nodemailer AUTH PLAIN / LOGIN + MAIL/RCPT/DATA
 * and stores complete raw MIME messages in an inspectable inbox array.
 */
function startLocalSmtpServer() {
  const inbox = [];
  const server = net.createServer((socket) => {
    let buffer = '';
    let inData = false;
    let dataLines = [];
    let authLoginStep = 0;
    let envelope = { mailFrom: '', rcptTo: [] };

    socket.write('220 127.0.0.1 ESMTP ClassPulseLocalTest\r\n');

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      while (true) {
        const idx = buffer.indexOf('\r\n');
        if (idx === -1) break;
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);

        if (inData) {
          if (line === '.') {
            inData = false;
            const raw = dataLines.join('\r\n');
            const decoded = decodeQuotedPrintable(raw);
            const unfolded = raw.replace(/\r?\n[ \t]+/g, ' ');
            const subjectMatch = unfolded.match(/^Subject:\s*(.+)$/im);
            inbox.push({
              mailFrom: envelope.mailFrom,
              rcptTo: [...envelope.rcptTo],
              subject: subjectMatch ? decodeMimeHeader(subjectMatch[1].trim()) : '',
              raw,
              decoded,
              receivedAt: Date.now(),
            });
            dataLines = [];
            envelope = { mailFrom: '', rcptTo: [] };
            socket.write('250 2.0.0 OK queued\r\n');
          } else {
            dataLines.push(line.startsWith('..') ? line.slice(1) : line);
          }
          continue;
        }

        if (authLoginStep === 1) {
          authLoginStep = 2;
          socket.write('334 UGFzc3dvcmQ6\r\n'); // Password:
          continue;
        }
        if (authLoginStep === 2) {
          authLoginStep = 0;
          socket.write('235 2.7.0 Authentication successful\r\n');
          continue;
        }

        const upper = line.toUpperCase();
        if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
          socket.write('250-127.0.0.1\r\n250-AUTH PLAIN LOGIN\r\n250 SIZE 10485760\r\n');
        } else if (upper.startsWith('AUTH PLAIN')) {
          socket.write('235 2.7.0 Authentication successful\r\n');
        } else if (upper.startsWith('AUTH LOGIN')) {
          authLoginStep = 1;
          socket.write('334 VXNlcm5hbWU6\r\n'); // Username:
        } else if (upper.startsWith('MAIL FROM:')) {
          envelope.mailFrom = line.slice(10).trim();
          socket.write('250 2.1.0 Sender OK\r\n');
        } else if (upper.startsWith('RCPT TO:')) {
          envelope.rcptTo.push(line.slice(8).trim());
          socket.write('250 2.1.5 Recipient OK\r\n');
        } else if (upper === 'DATA') {
          inData = true;
          dataLines = [];
          socket.write('354 Start mail input; end with <CRLF>.<CRLF>\r\n');
        } else if (upper === 'RSET') {
          envelope = { mailFrom: '', rcptTo: [] };
          socket.write('250 2.0.0 OK\r\n');
        } else if (upper === 'NOOP') {
          socket.write('250 2.0.0 OK\r\n');
        } else if (upper === 'QUIT') {
          socket.write('221 2.0.0 Bye\r\n');
          socket.end();
        } else {
          socket.write('250 OK\r\n');
        }
      }
    });
  });

  return new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        port,
        inbox,
        close: () => new Promise((res) => server.close(() => res())),
      });
    });
    server.on('error', reject);
  });
}

function makeRequest(baseUrl, method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(url, { method, headers }, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        let parsed;
        try {
          parsed = JSON.parse(data);
        } catch {
          parsed = data;
        }
        resolve({ status: res.statusCode, body: parsed, raw: data });
      });
    });
    req.on('error', reject);
    if (body !== null) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function spawnTestServer(extraEnv = {}) {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  let logs = '';

  const child = spawn(process.execPath, ['server.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: 'development',
      AUTH_RATE_LIMIT_MAX: '500',
      ...extraEnv,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stdout.on('data', (d) => {
    logs += d.toString('utf8');
  });
  child.stderr.on('data', (d) => {
    logs += d.toString('utf8');
  });

  // Wait for /api/health to respond 200
  const deadline = Date.now() + 12000;
  let ready = false;
  while (Date.now() < deadline) {
    try {
      const h = await makeRequest(baseUrl, 'GET', '/api/health');
      if (h.status === 200) {
        ready = true;
        break;
      }
    } catch {
      // Wait for startup
    }
    await delay(150);
  }

  if (!ready) {
    child.kill('SIGTERM');
    throw new Error(`Isolated ClassPulse test server failed to start on ${baseUrl}. Logs:\n${logs}`);
  }

  return {
    baseUrl,
    getLogs: () => logs,
    stop: async () => {
      child.kill('SIGTERM');
      await delay(150);
    },
  };
}

function extractOtpFromEmail(emailObj) {
  const match =
    emailObj.decoded.match(/verification code is:\s*(\d{6})/i) ||
    emailObj.decoded.match(/password reset code is:\s*(\d{6})/i) ||
    emailObj.decoded.match(/\b(\d{6})\b/);
  return match ? match[1] : null;
}

function extractInviteTokenFromEmail(emailObj) {
  const match = emailObj.decoded.match(/\/login\?invite=([a-f0-9]{64})/i);
  return match ? match[1] : null;
}

test('ClassPulse Complete 18-Scenario Real SMTP Email OTP & Security Suite', async (t) => {
  const smtp = await startLocalSmtpServer();
  const srv = await spawnTestServer({
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(smtp.port),
    SMTP_SECURE: 'false',
    SMTP_USER: 'noreply@classpulse.local',
    SMTP_PASSWORD: 'TestSmtpAppPassword!2025',
    SMTP_FROM_EMAIL: 'noreply@classpulse.local',
    SMTP_FROM_NAME: 'ClassPulse',
    OTP_EXPIRY_MINUTES: '5',
    OTP_RESEND_COOLDOWN_SECONDS: '2',
    OTP_MAX_ATTEMPTS: '5',
    OTP_MAX_SENDS_PER_15M: '5',
  });

  const observedSecrets = [];
  const studentEmail = `otp.student.${Date.now()}@university.edu`;
  const studentPassword1 = 'CampusPass@2025!';
  const studentPassword2 = 'NewCampusPass#2026!';
  let firstOtp = '';
  let verifiedStudentToken = '';
  let verifiedStudentId = 0;

  try {
    // 1. Register with valid email + strong password + roll number
    await t.test('1. Register student sends real OTP email and returns pending status with NO token or OTP', async () => {
      const health = await makeRequest(srv.baseUrl, 'GET', '/api/health');
      assert.equal(health.status, 200);
      assert.equal(health.body.email.configured, true);

      const res = await makeRequest(srv.baseUrl, 'POST', '/api/auth/register', {
        name: 'Aarav Kulkarni',
        email: studentEmail.toUpperCase(), // verify normalization to lowercase
        password: studentPassword1,
        confirm_password: studentPassword1,
        roll_no: '22bcse401',
        department: 'CSE (AI/ML)',
        role: 'student',
      });

      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);
      assert.equal(res.body.requiresVerification, true);
      assert.equal(res.body.email, studentEmail);
      assert.equal(res.body.user.email_verified, false);
      assert.equal(res.body.user.account_status, 'pending_verification');
      assert.equal(res.body.token, undefined, 'Must NOT issue JWT before email verification');
      assert.equal(res.body.otp, undefined, 'Must NEVER expose OTP in API response');
      assert.equal(res.body.user.password_hash, undefined, 'Must NEVER expose password hash');
      verifiedStudentId = res.body.user.id;
    });

    // 2. Receive actual branded HTML email in SMTP inbox and extract 6-digit OTP
    await t.test('2. Real Nodemailer SMTP delivery contains branded HTML template & 6-digit OTP', async () => {
      const msg = smtp.inbox.find((m) => m.rcptTo.some((r) => r.toLowerCase().includes(studentEmail)));
      assert.ok(msg, 'Verification email must arrive in SMTP inbox');
      assert.ok(
        msg.decoded.includes('Verify your email address') || msg.subject.includes('Verify your email address'),
        'Email subject must match ClassPulse verification subject'
      );
      assert.ok(msg.decoded.includes('ClassPulse'), 'Email must include ClassPulse branding');
      assert.ok(msg.decoded.includes('Never share this OTP'), 'Email must include security warning');

      firstOtp = extractOtpFromEmail(msg);
      assert.match(firstOtp, /^\d{6}$/, 'Extracted OTP must be exactly 6 numeric digits');
      observedSecrets.push(firstOtp);
    });

    // 3. Reject login BEFORE email verification
    await t.test('3. Reject login BEFORE email verification (403 EMAIL_NOT_VERIFIED)', async () => {
      const res = await makeRequest(srv.baseUrl, 'POST', '/api/auth/login', {
        email: studentEmail,
        password: studentPassword1,
      });
      assert.equal(res.status, 403);
      assert.equal(res.body.code, 'EMAIL_NOT_VERIFIED');
      assert.equal(res.body.token, undefined);
    });

    // 4. Reject incorrect OTP and increment attempt count
    await t.test('4. Reject incorrect OTP (400) and report remaining attempts', async () => {
      const wrongOtp = firstOtp === '000000' ? '111111' : '000000';
      const res = await makeRequest(srv.baseUrl, 'POST', '/api/auth/verify-email', {
        email: studentEmail,
        otp: wrongOtp,
      });
      assert.equal(res.status, 400);
      assert.equal(res.body.code, 'OTP_INVALID');
      assert.equal(res.body.attemptsRemaining, 4);
    });

    // 5. Verify correct OTP activates account
    await t.test('5. Verify correct OTP (200) activates student account and issues JWT', async () => {
      const res = await makeRequest(srv.baseUrl, 'POST', '/api/auth/verify-email', {
        email: studentEmail,
        otp: firstOtp,
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.verified, true);
      assert.equal(res.body.user.email_verified, true);
      assert.equal(res.body.user.account_status, 'active');
      assert.ok(res.body.token, 'Verified user should receive JWT');
      verifiedStudentToken = res.body.token;
    });

    // 6. Reject reused OTP
    await t.test('6. Reject reused OTP (400) after account verification', async () => {
      const res = await makeRequest(srv.baseUrl, 'POST', '/api/auth/verify-email', {
        email: studentEmail,
        otp: firstOtp,
      });
      assert.equal(res.status, 400);
    });

    // 7. Reject OTP after maximum attempts (429) & invalidate OTP
    await t.test('7. Reject OTP after maximum attempts (429) and invalidate OTP even if correct code entered later', async () => {
      const lockEmail = `lockout.${Date.now()}@university.edu`;
      const reg = await makeRequest(srv.baseUrl, 'POST', '/api/auth/register', {
        name: 'Lockout Test Student',
        email: lockEmail,
        password: studentPassword1,
        confirm_password: studentPassword1,
        roll_no: '22BCSE402',
      });
      assert.equal(reg.status, 201);

      const msg = smtp.inbox.find((m) => m.rcptTo.some((r) => r.toLowerCase().includes(lockEmail)));
      assert.ok(msg);
      const realOtp = extractOtpFromEmail(msg);
      observedSecrets.push(realOtp);
      const wrongOtp = realOtp === '999999' ? '888888' : '999999';

      for (let i = 1; i <= 4; i++) {
        const bad = await makeRequest(srv.baseUrl, 'POST', '/api/auth/verify-email', {
          email: lockEmail,
          otp: wrongOtp,
        });
        assert.equal(bad.status, 400);
      }

      const fifth = await makeRequest(srv.baseUrl, 'POST', '/api/auth/verify-email', {
        email: lockEmail,
        otp: wrongOtp,
      });
      assert.equal(fifth.status, 429);
      assert.equal(fifth.body.code, 'OTP_MAX_ATTEMPTS');

      // Now even the original valid OTP must be rejected because it was invalidated
      const afterLock = await makeRequest(srv.baseUrl, 'POST', '/api/auth/verify-email', {
        email: lockEmail,
        otp: realOtp,
      });
      assert.equal(afterLock.status, 400);
      assert.equal(afterLock.body.code, 'OTP_ALREADY_USED');
    });

    // 8. Reject expired OTP on real clock expiry
    await t.test('8. Reject expired OTP (400 OTP_EXPIRED) after real TTL expiration', async () => {
      const shortSrv = await spawnTestServer({
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(smtp.port),
        SMTP_SECURE: 'false',
        SMTP_USER: 'noreply@classpulse.local',
        SMTP_PASSWORD: 'TestSmtpAppPassword!2025',
        SMTP_FROM_EMAIL: 'noreply@classpulse.local',
        OTP_EXPIRY_SECONDS: '1',
      });

      try {
        const expEmail = `expired.${Date.now()}@university.edu`;
        const reg = await makeRequest(shortSrv.baseUrl, 'POST', '/api/auth/register', {
          name: 'Expiry Test Student',
          email: expEmail,
          password: studentPassword1,
          confirm_password: studentPassword1,
          roll_no: '22BCSE403',
        });
        assert.equal(reg.status, 201);

        const msg = smtp.inbox.find((m) => m.rcptTo.some((r) => r.toLowerCase().includes(expEmail)));
        assert.ok(msg);
        const expOtp = extractOtpFromEmail(msg);
        observedSecrets.push(expOtp);

        await delay(1250);

        const verifyRes = await makeRequest(shortSrv.baseUrl, 'POST', '/api/auth/verify-email', {
          email: expEmail,
          otp: expOtp,
        });
        assert.equal(verifyRes.status, 400);
        assert.equal(verifyRes.body.code, 'OTP_EXPIRED');
      } finally {
        await shortSrv.stop();
      }
    });

    // 9. Resend OTP enforces cooldown (429), succeeds after cooldown, and invalidates previous OTP
    await t.test('9. Resend OTP enforces cooldown (429), sends new OTP after cooldown, and invalidates old OTP', async () => {
      const resendEmail = `resend.${Date.now()}@university.edu`;
      const reg = await makeRequest(srv.baseUrl, 'POST', '/api/auth/register', {
        name: 'Resend Test Student',
        email: resendEmail,
        password: studentPassword1,
        confirm_password: studentPassword1,
        roll_no: '22BCSE404',
      });
      assert.equal(reg.status, 201);

      const firstMsg = smtp.inbox.find((m) => m.rcptTo.some((r) => r.toLowerCase().includes(resendEmail)));
      const oldOtp = extractOtpFromEmail(firstMsg);
      observedSecrets.push(oldOtp);

      // Immediate resend must be blocked by cooldown
      const tooSoon = await makeRequest(srv.baseUrl, 'POST', '/api/auth/resend-otp', {
        email: resendEmail,
      });
      assert.equal(tooSoon.status, 429);
      assert.equal(tooSoon.body.code, 'OTP_COOLDOWN');
      assert.ok(tooSoon.body.retryAfterSeconds >= 1);

      // Wait for 2-second cooldown configured for test server
      await delay(2150);

      const resent = await makeRequest(srv.baseUrl, 'POST', '/api/auth/resend-otp', {
        email: resendEmail,
      });
      assert.equal(resent.status, 200);
      assert.equal(resent.body.otp, undefined);

      const matchingMsgs = smtp.inbox.filter((m) =>
        m.rcptTo.some((r) => r.toLowerCase().includes(resendEmail))
      );
      assert.equal(matchingMsgs.length, 2, 'A second real email must have been delivered');
      const newOtp = extractOtpFromEmail(matchingMsgs[1]);
      observedSecrets.push(newOtp);

      // Old OTP must fail if different from new OTP
      if (oldOtp !== newOtp) {
        const tryOld = await makeRequest(srv.baseUrl, 'POST', '/api/auth/verify-email', {
          email: resendEmail,
          otp: oldOtp,
        });
        assert.equal(tryOld.status, 400);
      }

      // New OTP must verify successfully
      const tryNew = await makeRequest(srv.baseUrl, 'POST', '/api/auth/verify-email', {
        email: resendEmail,
        otp: newOtp,
      });
      assert.equal(tryNew.status, 200);
      assert.equal(tryNew.body.verified, true);
    });

    // 10. Reject duplicate registration (409)
    await t.test('10. Reject duplicate registration (409)', async () => {
      const dup = await makeRequest(srv.baseUrl, 'POST', '/api/auth/register', {
        name: 'Duplicate Student',
        email: studentEmail,
        password: studentPassword1,
        confirm_password: studentPassword1,
        roll_no: '22BCSE401',
      });
      assert.equal(dup.status, 409);
    });

    // 11. Reject wrong password & nonexistent email with identical generic 401
    await t.test('11. Reject wrong password and nonexistent email with generic 401 (no enumeration)', async () => {
      const wrongPw = await makeRequest(srv.baseUrl, 'POST', '/api/auth/login', {
        email: studentEmail,
        password: 'WrongPassword@999',
      });
      const noUser = await makeRequest(srv.baseUrl, 'POST', '/api/auth/login', {
        email: `ghost.${Date.now()}@university.edu`,
        password: studentPassword1,
      });
      assert.equal(wrongPw.status, 401);
      assert.equal(noUser.status, 401);
      assert.equal(wrongPw.body.error, noUser.body.error);
    });

    // 12. Allow login with correct password and verified email
    await t.test('12. Allow login with correct password after email verification (200)', async () => {
      const res = await makeRequest(srv.baseUrl, 'POST', '/api/auth/login', {
        email: studentEmail,
        password: studentPassword1,
      });
      assert.equal(res.status, 200);
      assert.ok(res.body.token);
      assert.equal(res.body.user.email_verified, true);
      verifiedStudentToken = res.body.token;
    });

    // 13. Reject disabled account (403) and revoke active JWT immediately
    await t.test('13. Reject disabled account (403) and immediately block existing JWT', async () => {
      const facultyLogin = await makeRequest(srv.baseUrl, 'POST', '/api/auth/login', {
        email: 'rajesh.sharma@college.edu',
        password: 'Password@123',
      });
      assert.equal(facultyLogin.status, 200);
      const facultyToken = facultyLogin.body.token;

      // Disable the verified student
      const dis = await makeRequest(
        srv.baseUrl,
        'PATCH',
        `/api/auth/admin/users/${verifiedStudentId}/status`,
        { account_status: 'disabled' },
        facultyToken
      );
      assert.equal(dis.status, 200);

      // Existing student JWT must now be rejected immediately
      const meBlocked = await makeRequest(srv.baseUrl, 'GET', '/api/auth/me', null, verifiedStudentToken);
      assert.equal(meBlocked.status, 403);
      assert.equal(meBlocked.body.code, 'ACCOUNT_DISABLED');

      // Login must be rejected
      const loginBlocked = await makeRequest(srv.baseUrl, 'POST', '/api/auth/login', {
        email: studentEmail,
        password: studentPassword1,
      });
      assert.equal(loginBlocked.status, 403);
      assert.equal(loginBlocked.body.code, 'ACCOUNT_DISABLED');

      // Re-enable student for password reset tests
      const reactivate = await makeRequest(
        srv.baseUrl,
        'PATCH',
        `/api/auth/admin/users/${verifiedStudentId}/status`,
        { account_status: 'active', email_verified: true },
        facultyToken
      );
      assert.equal(reactivate.status, 200);

      // Re-login to obtain a fresh pre-reset JWT
      const relogin = await makeRequest(srv.baseUrl, 'POST', '/api/auth/login', {
        email: studentEmail,
        password: studentPassword1,
      });
      assert.equal(relogin.status, 200);
      verifiedStudentToken = relogin.body.token;
    });

    // 14. Forgot password sends real reset OTP email & returns generic 200 for unknown email
    let resetOtp = '';
    await t.test('14. Forgot password emails real reset OTP and hides unknown email existence', async () => {
      const unknownRes = await makeRequest(srv.baseUrl, 'POST', '/api/auth/forgot-password', {
        email: `nobody.${Date.now()}@university.edu`,
      });
      assert.equal(unknownRes.status, 200);

      const beforeCount = smtp.inbox.length;
      const knownRes = await makeRequest(srv.baseUrl, 'POST', '/api/auth/forgot-password', {
        email: studentEmail,
      });
      assert.equal(knownRes.status, 200);
      assert.equal(knownRes.body.message, unknownRes.body.message);
      assert.equal(knownRes.body.otp, undefined);

      assert.equal(smtp.inbox.length, beforeCount + 1, 'Password reset email must be delivered');
      const resetMsg = smtp.inbox[smtp.inbox.length - 1];
      assert.ok(
        resetMsg.decoded.includes('Reset your password') || resetMsg.subject.includes('Reset your password')
      );
      resetOtp = extractOtpFromEmail(resetMsg);
      assert.match(resetOtp, /^\d{6}$/);
      observedSecrets.push(resetOtp);
    });

    // 15. Password reset with OTP updates password and revokes prior JWT immediately
    await t.test('15. Reset password with OTP succeeds (200) and revokes previous JWT immediately (401)', async () => {
      const res = await makeRequest(srv.baseUrl, 'POST', '/api/auth/reset-password', {
        email: studentEmail,
        otp: resetOtp,
        new_password: studentPassword2,
        confirm_password: studentPassword2,
      });
      assert.equal(res.status, 200);

      // Previously issued JWT MUST now be rejected with 401 SESSION_REVOKED
      const oldSession = await makeRequest(srv.baseUrl, 'GET', '/api/auth/me', null, verifiedStudentToken);
      assert.equal(oldSession.status, 401);
      assert.equal(oldSession.body.code, 'SESSION_REVOKED');

      // Reusing reset OTP must fail
      const reuseReset = await makeRequest(srv.baseUrl, 'POST', '/api/auth/reset-password', {
        email: studentEmail,
        otp: resetOtp,
        new_password: 'AnotherPass@2027!',
        confirm_password: 'AnotherPass@2027!',
      });
      assert.equal(reuseReset.status, 400);
    });

    // 16. Old password rejected (401) and new password accepted (200)
    await t.test('16. Old password fails (401) and new password logs in successfully (200)', async () => {
      const oldPwLogin = await makeRequest(srv.baseUrl, 'POST', '/api/auth/login', {
        email: studentEmail,
        password: studentPassword1,
      });
      assert.equal(oldPwLogin.status, 401);

      const newPwLogin = await makeRequest(srv.baseUrl, 'POST', '/api/auth/login', {
        email: studentEmail,
        password: studentPassword2,
      });
      assert.equal(newPwLogin.status, 200);
      assert.ok(newPwLogin.body.token);
      verifiedStudentToken = newPwLogin.body.token;
    });

    // 17. Role-based authorization & single-use Faculty Invitation flow
    await t.test('17. Public faculty signup blocked (403); student cannot invite faculty (403); single-use faculty invite works', async () => {
      // Public teacher registration blocked
      const pubTeacher = await makeRequest(srv.baseUrl, 'POST', '/api/auth/register', {
        name: 'Unauthorized Teacher',
        email: `unauth.faculty.${Date.now()}@college.edu`,
        password: studentPassword1,
        confirm_password: studentPassword1,
        roll_no: 'FAC100',
        role: 'teacher',
      });
      assert.equal(pubTeacher.status, 403);

      // Student cannot invite faculty
      const studentInvite = await makeRequest(
        srv.baseUrl,
        'POST',
        '/api/auth/faculty/invite',
        { name: 'Dr. Fake', email: `fake.${Date.now()}@college.edu` },
        verifiedStudentToken
      );
      assert.equal(studentInvite.status, 403);

      // Authorized faculty invites a new colleague
      const facultyLogin = await makeRequest(srv.baseUrl, 'POST', '/api/auth/login', {
        email: 'rajesh.sharma@college.edu',
        password: 'Password@123',
      });
      const facultyToken = facultyLogin.body.token;
      const invitedEmail = `dr.mehta.${Date.now()}@college.edu`;

      const inviteRes = await makeRequest(
        srv.baseUrl,
        'POST',
        '/api/auth/faculty/invite',
        {
          name: 'Dr. Kavita Mehta',
          email: invitedEmail,
          department: 'Computer Science & Engineering',
          roll_no: 'FAC-CSE-09',
        },
        facultyToken
      );
      assert.equal(inviteRes.status, 201);
      assert.equal(inviteRes.body.token, undefined, 'Raw invite token must NEVER be returned in API response');

      const inviteMsg = smtp.inbox.find((m) => m.rcptTo.some((r) => r.toLowerCase().includes(invitedEmail)));
      assert.ok(inviteMsg, 'Faculty invite email must arrive via SMTP');
      const inviteToken = extractInviteTokenFromEmail(inviteMsg);
      assert.ok(inviteToken && inviteToken.length === 64, 'Invite email must contain 64-hex cryptographic token');
      observedSecrets.push(inviteToken);

      // Accept invite once
      const acceptRes = await makeRequest(srv.baseUrl, 'POST', '/api/auth/faculty/accept-invite', {
        token: inviteToken,
        password: 'FacultySecure@2025!',
        confirm_password: 'FacultySecure@2025!',
      });
      assert.equal(acceptRes.status, 201);
      assert.equal(acceptRes.body.user.role, 'teacher');
      assert.equal(acceptRes.body.user.email_verified, true);
      assert.ok(acceptRes.body.token);

      // Single-use: reusing invite token must fail
      const reuseInvite = await makeRequest(srv.baseUrl, 'POST', '/api/auth/faculty/accept-invite', {
        token: inviteToken,
        password: 'FacultySecure@2025!',
        confirm_password: 'FacultySecure@2025!',
      });
      assert.equal(reuseInvite.status, 400);
    });

    // 18. Verify ZERO OTPs, invite tokens, or SMTP password leaked into server stdout/stderr logs
    await t.test('18. Zero plaintext OTPs, invite tokens, or SMTP password exposed in server stdout/stderr logs', async () => {
      const serverLogs = srv.getLogs();
      assert.ok(observedSecrets.length >= 5, 'Should have captured multiple OTPs and invite token for leak audit');
      assert.equal(serverLogs.includes('TestSmtpAppPassword!2025'), false, 'SMTP_PASSWORD must NEVER appear in logs');
      for (const secret of observedSecrets) {
        assert.equal(
          serverLogs.includes(secret),
          false,
          `CRITICAL SECURITY FAILURE: Secret value leaked in server logs!`
        );
      }
    });

    // 19. Safe Faculty-only SMTP connectivity check & diagnostic test email (zero credential exposure)
    await t.test('19. Faculty-only SMTP verify & diagnostic test email work without exposing credentials', async () => {
      // Student must be blocked (403)
      const studentVerify = await makeRequest(srv.baseUrl, 'POST', '/api/auth/smtp/verify', {}, verifiedStudentToken);
      assert.equal(studentVerify.status, 403);

      const facultyLogin = await makeRequest(srv.baseUrl, 'POST', '/api/auth/login', {
        email: 'rajesh.sharma@college.edu',
        password: 'Password@123',
      });
      assert.equal(facultyLogin.status, 200);
      const facultyToken = facultyLogin.body.token;

      // Faculty verifies live SMTP handshake
      const verifyRes = await makeRequest(srv.baseUrl, 'POST', '/api/auth/smtp/verify', {}, facultyToken);
      assert.equal(verifyRes.status, 200);
      assert.equal(verifyRes.body.ok, true);
      assert.equal(verifyRes.body.configured, true);
      assert.equal(verifyRes.raw.includes('TestSmtpAppPassword!2025'), false);
      assert.equal(verifyRes.raw.includes('noreply@classpulse.local'), false);

      // Faculty triggers real diagnostic test email
      const diagEmail = `smtp.diag.${Date.now()}@university.edu`;
      const beforeCount = smtp.inbox.length;
      const testEmailRes = await makeRequest(
        srv.baseUrl,
        'POST',
        '/api/auth/smtp/test-email',
        { to: diagEmail },
        facultyToken
      );
      assert.equal(testEmailRes.status, 200);
      assert.equal(testEmailRes.body.sent, true);
      assert.equal(smtp.inbox.length, beforeCount + 1);
      const delivered = smtp.inbox[smtp.inbox.length - 1];
      assert.ok(delivered.subject.includes('SMTP Delivery Test'));
    });
  } finally {
    await srv.stop();
    await smtp.close();
  }
});
