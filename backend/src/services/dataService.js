/**
 * ClassPulse — Relational Data Access Service
 * Executes parameterized MySQL 8.0 prepared statements & transactions when connected,
 * and falls back transparently to the in-memory store when running without a reachable MySQL daemon.
 */

import {
  isDbConnected,
  assertPersistenceAvailable,
  executeQuery,
  getTransactionConnection,
} from '../../config/database.js';
import { classpulseStore } from '../store/classpulseStore.js';

function fallbackStore() {
  assertPersistenceAvailable();
  return classpulseStore;
}

function parseJsonColumn(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function toMysqlDatetime(isoOrDate) {
  const d = isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(d.getTime())) {
    return new Date().toISOString().slice(0, 19).replace('T', ' ');
  }
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

function toIsoStringSafe(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? String(val) : parsed.toISOString();
}

export const dataService = {
  // =====================================================================
  // TABLE STATS & HEALTH
  // =====================================================================
  async getTableStats() {
    if (isDbConnected()) {
      const queries = [
        ['users', 'SELECT COUNT(*) AS cnt FROM users'],
        ['courses', 'SELECT COUNT(*) AS cnt FROM courses'],
        ['enrollments', 'SELECT COUNT(*) AS cnt FROM enrollments'],
        ['sessions', 'SELECT COUNT(*) AS cnt FROM sessions'],
        ['attendance', 'SELECT COUNT(*) AS cnt FROM attendance'],
        ['attendance_audit_logs', 'SELECT COUNT(*) AS cnt FROM attendance_audit_logs'],
        ['polls', 'SELECT COUNT(*) AS cnt FROM polls'],
        ['poll_responses', 'SELECT COUNT(*) AS cnt FROM poll_responses'],
        ['doubts', 'SELECT COUNT(*) AS cnt FROM doubts'],
        ['quizzes', 'SELECT COUNT(*) AS cnt FROM quizzes'],
        ['quiz_submissions', 'SELECT COUNT(*) AS cnt FROM quiz_submissions'],
        ['syllabus_mappings', 'SELECT COUNT(*) AS cnt FROM syllabus_mappings'],
        ['email_verification_otps', 'SELECT COUNT(*) AS cnt FROM email_verification_otps'],
        ['faculty_invitations', 'SELECT COUNT(*) AS cnt FROM faculty_invitations'],
      ];
      const stats = {};
      for (const [key, sql] of queries) {
        try {
          const rows = await executeQuery(sql);
          stats[key] = Number(rows[0]?.cnt || 0);
        } catch {
          stats[key] = 0;
        }
      }
      return stats;
    }
    return fallbackStore().getTableStats();
  },

  // =====================================================================
  // USERS, EMAIL OTP VERIFICATION & FACULTY INVITATIONS
  // =====================================================================
  _normalizeUserRow(row) {
    if (!row) return null;
    return {
      ...row,
      email_verified: row.email_verified !== undefined ? Boolean(row.email_verified) : false,
      account_status: row.account_status || (row.email_verified ? 'active' : 'pending_verification'),
      email_verified_at: toIsoStringSafe(row.email_verified_at),
      token_version: Number(row.token_version || 1),
      created_at: toIsoStringSafe(row.created_at),
    };
  },

  async findUserByEmail(email) {
    if (isDbConnected()) {
      const rows = await executeQuery(
        `SELECT id, name, email, password_hash, role, department, roll_no,
                email_verified, account_status, email_verified_at, token_version, created_at
         FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1`,
        [email]
      );
      return this._normalizeUserRow(rows[0]);
    }
    return fallbackStore().findUserByEmail(email) || null;
  },

  async findUserById(id) {
    if (isDbConnected()) {
      const rows = await executeQuery(
        `SELECT id, name, email, password_hash, role, department, roll_no,
                email_verified, account_status, email_verified_at, token_version, created_at
         FROM users WHERE id = ? LIMIT 1`,
        [id]
      );
      return this._normalizeUserRow(rows[0]);
    }
    return fallbackStore().findUserById(id) || null;
  },

  async createUser({
    name,
    email,
    password_hash,
    role,
    department,
    roll_no,
    email_verified = false,
    account_status = null,
  }) {
    const verifiedFlag = Boolean(email_verified);
    const status = account_status || (verifiedFlag ? 'active' : 'pending_verification');
    if (isDbConnected()) {
      const dept = department && department.trim() ? department.trim() : 'Computer Science & Engineering';
      const roll = roll_no && roll_no.trim() ? roll_no.trim() : null;
      const result = await executeQuery(
        `INSERT INTO users (name, email, password_hash, role, department, roll_no, email_verified, account_status, email_verified_at, token_version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [name, email.toLowerCase(), password_hash, role, dept, roll, verifiedFlag ? 1 : 0, status, verifiedFlag ? toMysqlDatetime(new Date()) : null]
      );
      const userId = result.insertId;
      if (role === 'student' && verifiedFlag && status === 'active') {
        try {
          await executeQuery(
            `INSERT IGNORE INTO enrollments (course_id, student_id)
             SELECT id, ? FROM courses WHERE code IN ('CS402-AI', 'CS301-DB', 'GSS302')`,
            [userId]
          );
        } catch {
          // Optional if courses table not yet seeded
        }
      }
      return this.findUserById(userId);
    }
    return fallbackStore().createUser({
      name,
      email,
      password_hash,
      role,
      department,
      roll_no,
      email_verified: verifiedFlag,
      account_status: status,
    });
  },

  async createPendingStudentWithOtp({ name, email, password_hash, roll_no, department, otp_hash, expires_at }) {
    if (isDbConnected()) {
      const conn = await getTransactionConnection();
      try {
        await conn.beginTransaction();
        const dept = department && department.trim() ? department.trim() : 'Computer Science & Engineering';
        const roll = roll_no && roll_no.trim() ? roll_no.trim() : null;
        const [uRes] = await conn.execute(
          `INSERT INTO users (name, email, password_hash, role, department, roll_no, email_verified, account_status, email_verified_at, token_version)
           VALUES (?, ?, ?, 'student', ?, ?, 0, 'pending_verification', NULL, 1)`,
          [name, email.toLowerCase(), password_hash, dept, roll]
        );
        const userId = uRes.insertId;
        const [oRes] = await conn.execute(
          `INSERT INTO email_verification_otps (user_id, purpose, otp_hash, expires_at, attempts, consumed_at)
           VALUES (?, 'email_verification', ?, ?, 0, NULL)`,
          [userId, otp_hash, toMysqlDatetime(expires_at)]
        );
        await conn.commit();
        const user = await this.findUserById(userId);
        return {
          user,
          otpRecord: {
            id: oRes.insertId,
            user_id: userId,
            purpose: 'email_verification',
            expires_at: toIsoStringSafe(expires_at),
          },
        };
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }
    return fallbackStore().createPendingStudentWithOtp({
      name,
      email,
      password_hash,
      roll_no,
      department,
      otp_hash,
      expires_at,
    });
  },

  async deleteUserById(userId) {
    if (isDbConnected()) {
      const res = await executeQuery('DELETE FROM users WHERE id = ?', [userId]);
      return res.affectedRows > 0;
    }
    return fallbackStore().deleteUserById(userId);
  },

  async checkOtpSendRateLimit(userId, purpose, cooldownMs, maxSendsPer15Min) {
    if (isDbConnected()) {
      const rows = await executeQuery(
        `SELECT created_at FROM email_verification_otps
         WHERE user_id = ? AND purpose = ?
         ORDER BY created_at DESC LIMIT 10`,
        [userId, purpose]
      );
      const now = Date.now();
      const fifteenMinAgo = now - 15 * 60 * 1000;
      if (rows.length > 0) {
        const latestMs = new Date(rows[0].created_at).getTime();
        const elapsedMs = now - latestMs;
        if (elapsedMs < cooldownMs) {
          return {
            allowed: false,
            reason: 'cooldown',
            retryAfterSeconds: Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000)),
          };
        }
      }
      const countRecent = rows.filter((r) => new Date(r.created_at).getTime() >= fifteenMinAgo).length;
      if (countRecent >= maxSendsPer15Min) {
        return { allowed: false, reason: 'quota', retryAfterSeconds: 900 };
      }
      return { allowed: true, retryAfterSeconds: 0 };
    }
    return fallbackStore().checkOtpSendRateLimit(userId, purpose, cooldownMs, maxSendsPer15Min);
  },

  async issueOtpForUser(userId, purpose, otp_hash, expires_at) {
    if (isDbConnected()) {
      const conn = await getTransactionConnection();
      try {
        await conn.beginTransaction();
        await conn.execute(
          `UPDATE email_verification_otps
           SET consumed_at = CURRENT_TIMESTAMP
           WHERE user_id = ? AND purpose = ? AND consumed_at IS NULL`,
          [userId, purpose]
        );
        const [res] = await conn.execute(
          `INSERT INTO email_verification_otps (user_id, purpose, otp_hash, expires_at, attempts, consumed_at)
           VALUES (?, ?, ?, ?, 0, NULL)`,
          [userId, purpose, otp_hash, toMysqlDatetime(expires_at)]
        );
        await conn.commit();
        return {
          id: res.insertId,
          user_id: userId,
          purpose,
          otp_hash,
          expires_at: toIsoStringSafe(expires_at),
          attempts: 0,
          consumed_at: null,
        };
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }
    return fallbackStore().issueOtpForUser(userId, purpose, otp_hash, expires_at);
  },

  async getLatestActiveOtp(userId, purpose) {
    if (isDbConnected()) {
      const rows = await executeQuery(
        `SELECT id, user_id, purpose, otp_hash, expires_at, attempts, consumed_at, created_at
         FROM email_verification_otps
         WHERE user_id = ? AND purpose = ? AND consumed_at IS NULL
         ORDER BY id DESC LIMIT 1`,
        [userId, purpose]
      );
      if (!rows[0]) return null;
      return {
        ...rows[0],
        expires_at: toIsoStringSafe(rows[0].expires_at),
        consumed_at: toIsoStringSafe(rows[0].consumed_at),
        created_at: toIsoStringSafe(rows[0].created_at),
      };
    }
    return fallbackStore().getLatestActiveOtp(userId, purpose);
  },

  async getLatestOtpAny(userId, purpose) {
    if (isDbConnected()) {
      const rows = await executeQuery(
        `SELECT id, user_id, purpose, otp_hash, expires_at, attempts, consumed_at, created_at
         FROM email_verification_otps
         WHERE user_id = ? AND purpose = ?
         ORDER BY id DESC LIMIT 1`,
        [userId, purpose]
      );
      if (!rows[0]) return null;
      return {
        ...rows[0],
        expires_at: toIsoStringSafe(rows[0].expires_at),
        consumed_at: toIsoStringSafe(rows[0].consumed_at),
        created_at: toIsoStringSafe(rows[0].created_at),
      };
    }
    return fallbackStore().getLatestOtpAny(userId, purpose);
  },

  async incrementOtpAttempts(otpId, shouldInvalidate = false) {
    if (isDbConnected()) {
      if (shouldInvalidate) {
        await executeQuery(
          'UPDATE email_verification_otps SET attempts = attempts + 1, consumed_at = CURRENT_TIMESTAMP WHERE id = ?',
          [otpId]
        );
      } else {
        await executeQuery('UPDATE email_verification_otps SET attempts = attempts + 1 WHERE id = ?', [otpId]);
      }
      const rows = await executeQuery('SELECT * FROM email_verification_otps WHERE id = ? LIMIT 1', [otpId]);
      return rows[0] || null;
    }
    return fallbackStore().incrementOtpAttempts(otpId, shouldInvalidate);
  },

  async consumeOtpAndVerifyEmail(otpId, userId) {
    if (isDbConnected()) {
      const conn = await getTransactionConnection();
      try {
        await conn.beginTransaction();
        const [oRes] = await conn.execute(
          'UPDATE email_verification_otps SET consumed_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ? AND consumed_at IS NULL',
          [otpId, userId]
        );
        if (oRes.affectedRows === 0) {
          await conn.rollback();
          return null;
        }
        await conn.execute(
          `UPDATE users
           SET email_verified = 1, account_status = 'active', email_verified_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [userId]
        );
        try {
          await conn.execute(
            `INSERT IGNORE INTO enrollments (course_id, student_id)
             SELECT id, ? FROM courses WHERE code IN ('CS402-AI', 'CS301-DB', 'GSS302')`,
            [userId]
          );
        } catch {
          // Optional if courses not yet seeded
        }
        await conn.commit();
        return this.findUserById(userId);
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }
    return fallbackStore().consumeOtpAndVerifyEmail(otpId, userId);
  },

  async consumeOtpAndResetPassword(otpId, userId, newPasswordHash) {
    if (isDbConnected()) {
      const conn = await getTransactionConnection();
      try {
        await conn.beginTransaction();
        const [oRes] = await conn.execute(
          'UPDATE email_verification_otps SET consumed_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ? AND consumed_at IS NULL',
          [otpId, userId]
        );
        if (oRes.affectedRows === 0) {
          await conn.rollback();
          return null;
        }
        await conn.execute(
          `UPDATE users
           SET password_hash = ?, token_version = token_version + 1
           WHERE id = ?`,
          [newPasswordHash, userId]
        );
        await conn.commit();
        return this.findUserById(userId);
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }
    return fallbackStore().consumeOtpAndResetPassword(otpId, userId, newPasswordHash);
  },

  async setUserAccountStatus(userId, { account_status, email_verified }) {
    if (isDbConnected()) {
      const existing = await this.findUserById(userId);
      if (!existing) return null;
      const nextVerified = typeof email_verified === 'boolean' ? (email_verified ? 1 : 0) : existing.email_verified ? 1 : 0;
      const nextStatus = account_status || existing.account_status;
      const bumpToken = nextStatus === 'disabled' ? 1 : 0;
      await executeQuery(
        `UPDATE users
         SET email_verified = ?,
             account_status = ?,
             email_verified_at = IF(? = 1 AND email_verified_at IS NULL, CURRENT_TIMESTAMP, email_verified_at),
             token_version = token_version + ?
         WHERE id = ?`,
        [nextVerified, nextStatus, nextVerified, bumpToken, userId]
      );
      if (nextStatus === 'active' && existing.role === 'student') {
        try {
          await executeQuery(
            `INSERT IGNORE INTO enrollments (course_id, student_id)
             SELECT id, ? FROM courses WHERE code IN ('CS402-AI', 'CS301-DB', 'GSS302')`,
            [userId]
          );
        } catch {
          // Optional
        }
      }
      return this.findUserById(userId);
    }
    return fallbackStore().setUserAccountStatus(userId, { account_status, email_verified });
  },

  async createFacultyInvitation({ email, name, department, roll_no, token_hash, invited_by, expires_at }) {
    if (isDbConnected()) {
      const conn = await getTransactionConnection();
      try {
        await conn.beginTransaction();
        await conn.execute(
          'UPDATE faculty_invitations SET consumed_at = CURRENT_TIMESTAMP WHERE LOWER(email) = LOWER(?) AND consumed_at IS NULL',
          [email]
        );
        const [res] = await conn.execute(
          `INSERT INTO faculty_invitations (email, name, department, roll_no, token_hash, invited_by, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            email.toLowerCase(),
            name,
            department || 'Computer Science & Engineering',
            roll_no || null,
            token_hash,
            invited_by,
            toMysqlDatetime(expires_at),
          ]
        );
        await conn.commit();
        return {
          id: res.insertId,
          email: email.toLowerCase(),
          name,
          department: department || 'Computer Science & Engineering',
          roll_no: roll_no || null,
          invited_by,
          expires_at: toIsoStringSafe(expires_at),
        };
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }
    return fallbackStore().createFacultyInvitation({
      email,
      name,
      department,
      roll_no,
      token_hash,
      invited_by,
      expires_at,
    });
  },

  async acceptFacultyInvitation({ token_hash, password_hash }) {
    if (isDbConnected()) {
      const conn = await getTransactionConnection();
      try {
        await conn.beginTransaction();
        const [rows] = await conn.execute(
          'SELECT * FROM faculty_invitations WHERE token_hash = ? LIMIT 1 FOR UPDATE',
          [token_hash]
        );
        const invite = rows[0];
        if (!invite) {
          const err = new Error('Invalid faculty invitation token.');
          err.status = 400;
          throw err;
        }
        if (invite.consumed_at) {
          const err = new Error('This faculty invitation has already been used.');
          err.status = 400;
          throw err;
        }
        if (new Date(invite.expires_at).getTime() <= Date.now()) {
          const err = new Error('This faculty invitation has expired.');
          err.status = 400;
          throw err;
        }

        const [existing] = await conn.execute(
          'SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1',
          [invite.email]
        );
        if (existing.length > 0) {
          const err = new Error('An account with this email already exists.');
          err.status = 409;
          throw err;
        }

        await conn.execute('UPDATE faculty_invitations SET consumed_at = CURRENT_TIMESTAMP WHERE id = ?', [invite.id]);
        const [uRes] = await conn.execute(
          `INSERT INTO users (name, email, password_hash, role, department, roll_no, email_verified, account_status, email_verified_at, token_version)
           VALUES (?, ?, ?, 'teacher', ?, ?, 1, 'active', CURRENT_TIMESTAMP, 1)`,
          [invite.name, invite.email.toLowerCase(), password_hash, invite.department, invite.roll_no]
        );
        await conn.commit();
        return this.findUserById(uRes.insertId);
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }
    return fallbackStore().acceptFacultyInvitation({ token_hash, password_hash });
  },

  async updateUserProfile(userId, { name, department, roll_no }) {
    if (isDbConnected()) {
      const existing = await this.findUserById(userId);
      if (!existing) throw new Error('User not found');

      const nextName = name !== undefined && name.trim() ? name.trim() : existing.name;
      const nextDept = department !== undefined && department.trim() ? department.trim() : existing.department;
      const nextRoll = roll_no !== undefined ? (roll_no.trim() || null) : existing.roll_no;

      await executeQuery(
        'UPDATE users SET name = ?, department = ?, roll_no = ? WHERE id = ?',
        [nextName, nextDept, nextRoll, userId]
      );
      return this.findUserById(userId);
    }
    return fallbackStore().updateUserProfile(userId, { name, department, roll_no });
  },

  // =====================================================================
  // COURSES & ENROLLMENTS
  // =====================================================================
  async getAllCourses(currentUserId = null) {
    if (isDbConnected()) {
      const rows = await executeQuery(
        `SELECT
           c.id, c.code, c.title, c.department, c.semester, c.teacher_id, c.created_at,
           COALESCE(u.name, 'Department Faculty') AS teacher_name,
           (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS enrolled_count,
           (SELECT COUNT(*) FROM sessions s WHERE UPPER(s.course_code) = UPPER(c.code)) AS sessions_count,
           ${currentUserId ? 'EXISTS(SELECT 1 FROM enrollments e2 WHERE e2.course_id = c.id AND e2.student_id = ?) AS is_enrolled' : '0 AS is_enrolled'}
         FROM courses c
         LEFT JOIN users u ON u.id = c.teacher_id
         ORDER BY c.code ASC`,
        currentUserId ? [currentUserId] : []
      );
      return rows.map((r) => ({
        ...r,
        enrolled_count: Number(r.enrolled_count || 0),
        sessions_count: Number(r.sessions_count || 0),
        is_enrolled: Boolean(r.is_enrolled),
        created_at: toIsoStringSafe(r.created_at),
      }));
    }
    return fallbackStore().getAllCourses(currentUserId);
  },

  async createCourse({ code, title, department, semester, teacher_id }) {
    if (isDbConnected()) {
      const upperCode = code.trim().toUpperCase();
      const existing = await executeQuery('SELECT id FROM courses WHERE UPPER(code) = ? LIMIT 1', [upperCode]);
      if (existing.length > 0) {
        throw new Error(`Course with code '${upperCode}' already exists.`);
      }
      const result = await executeQuery(
        'INSERT INTO courses (code, title, department, semester, teacher_id) VALUES (?, ?, ?, ?, ?)',
        [
          upperCode,
          title.trim(),
          (department && department.trim()) || 'Computer Science & Engineering',
          (semester && semester.trim()) || 'Semester 6',
          teacher_id,
        ]
      );
      const courses = await this.getAllCourses(null);
      return courses.find((c) => c.id === result.insertId);
    }
    return fallbackStore().createCourse({ code, title, department, semester, teacher_id });
  },

  async getCourseById(courseId) {
    if (isDbConnected()) {
      const rows = await executeQuery('SELECT * FROM courses WHERE id = ? LIMIT 1', [courseId]);
      return rows[0] || null;
    }
    return fallbackStore().getCourseById(courseId);
  },

  async updateCourse(courseId, { title, department, semester }) {
    if (isDbConnected()) {
      const existing = await this.getCourseById(courseId);
      if (!existing) return null;
      await executeQuery(
        'UPDATE courses SET title = ?, department = ?, semester = ? WHERE id = ?',
        [
          (title && title.trim()) || existing.title,
          (department && department.trim()) || existing.department,
          (semester && semester.trim()) || existing.semester,
          courseId,
        ]
      );
      const all = await this.getAllCourses(null);
      return all.find((c) => c.id === courseId) || null;
    }
    return fallbackStore().updateCourse(courseId, { title, department, semester });
  },

  async getCourseStudents(courseId) {
    if (isDbConnected()) {
      const existing = await this.getCourseById(courseId);
      if (!existing) return null;
      const rows = await executeQuery(
        `SELECT u.id, u.name, u.email, u.roll_no, u.department, e.enrolled_at
         FROM enrollments e
         JOIN users u ON u.id = e.student_id
         WHERE e.course_id = ?
         ORDER BY u.name ASC`,
        [courseId]
      );
      const out = [];
      for (const r of rows) {
        const stats = await this.getStudentAttendanceStats(r.id);
        out.push({
          ...r,
          enrolled_at: toIsoStringSafe(r.enrolled_at),
          attendancePercentage: stats.percentage,
          isAtRisk: stats.percentage < 75,
        });
      }
      return out;
    }
    return fallbackStore().getCourseStudents(courseId);
  },

  async canUserAccessSession(user, sessionId) {
    if (!user || !user.id) {
      return { allowed: false, status: 401, reason: 'Authentication required.' };
    }
    const session = await this.getSessionById(sessionId);
    if (!session) {
      return { allowed: false, status: 404, reason: 'Session not found.' };
    }
    if (user.role === 'teacher') {
      return { allowed: true, session };
    }
    if (isDbConnected()) {
      const courseRows = await executeQuery(
        'SELECT id FROM courses WHERE UPPER(code) = UPPER(?) LIMIT 1',
        [session.course_code]
      );
      if (!courseRows[0]) {
        return { allowed: true, session };
      }
      const enrolled = await executeQuery(
        'SELECT id FROM enrollments WHERE course_id = ? AND student_id = ? LIMIT 1',
        [courseRows[0].id, user.id]
      );
      if (enrolled.length === 0) {
        return {
          allowed: false,
          status: 403,
          reason: `Forbidden: You are not enrolled in course ${session.course_code}.`,
          session,
        };
      }
      return { allowed: true, session };
    }
    const enrolled = fallbackStore().isStudentEnrolledInCourseCode(user.id, session.course_code);
    if (!enrolled) {
      return {
        allowed: false,
        status: 403,
        reason: `Forbidden: You are not enrolled in course ${session.course_code}.`,
        session,
      };
    }
    return { allowed: true, session };
  },

  async enrollStudentInCourse(courseId, studentId) {
    if (isDbConnected()) {
      const cRows = await executeQuery('SELECT id, code, title FROM courses WHERE id = ? LIMIT 1', [courseId]);
      if (!cRows[0]) throw new Error('Course not found');
      const existing = await executeQuery(
        'SELECT id, course_id, student_id, enrolled_at FROM enrollments WHERE course_id = ? AND student_id = ? LIMIT 1',
        [courseId, studentId]
      );
      if (existing.length > 0) {
        return { alreadyEnrolled: true, enrollment: existing[0], course: cRows[0] };
      }
      const result = await executeQuery(
        'INSERT INTO enrollments (course_id, student_id) VALUES (?, ?)',
        [courseId, studentId]
      );
      return {
        alreadyEnrolled: false,
        enrollment: { id: result.insertId, course_id: courseId, student_id: studentId, enrolled_at: new Date().toISOString() },
        course: cRows[0],
      };
    }
    return fallbackStore().enrollStudentInCourse(courseId, studentId);
  },

  async getStudentRoster() {
    if (isDbConnected()) {
      const students = await executeQuery(
        "SELECT id, name, email, roll_no, department FROM users WHERE role = 'student' ORDER BY name ASC"
      );
      const roster = [];
      for (const st of students) {
        const stats = await this.getStudentAttendanceStats(st.id);
        const [eRow, pRow, dRow] = await Promise.all([
          executeQuery('SELECT COUNT(*) AS cnt FROM enrollments WHERE student_id = ?', [st.id]),
          executeQuery('SELECT COUNT(*) AS cnt FROM poll_responses WHERE student_id = ?', [st.id]),
          executeQuery('SELECT COUNT(*) AS cnt FROM doubts WHERE student_id = ?', [st.id]),
        ]);
        roster.push({
          id: st.id,
          name: st.name,
          email: st.email,
          roll_no: st.roll_no || null,
          department: st.department || 'CSE',
          enrolledCourses: Number(eRow[0]?.cnt || 0),
          attendancePercentage: stats.percentage,
          isAtRisk: stats.percentage < 75,
          attended: stats.presentCount,
          late: stats.lateCount,
          totalSessions: stats.totalSessions,
          pollVotes: Number(pRow[0]?.cnt || 0),
          doubtsAsked: Number(dRow[0]?.cnt || 0),
        });
      }
      return roster;
    }
    return fallbackStore().getStudentRoster();
  },

  // =====================================================================
  // SESSIONS (CRUD + ATTENDANCE WINDOW)
  // =====================================================================
  async getAllSessions(currentUser = null) {
    if (isDbConnected()) {
      const isStudent = currentUser && currentUser.role === 'student';
      const rows = await executeQuery(
        `SELECT
          s.id, s.title, s.course_code, s.teacher_id, s.status, s.attendance_open, s.scheduled_at, s.created_at,
          COALESCE(u.name, 'Unknown Faculty') AS teacher_name,
          (SELECT COUNT(*) FROM attendance a WHERE a.session_id = s.id AND a.status IN ('present', 'late')) AS present_count,
          (SELECT COUNT(*) FROM doubts d WHERE d.session_id = s.id) AS doubts_count,
          (SELECT COUNT(*) FROM polls p WHERE p.session_id = s.id) AS polls_count
          ${isStudent ? ', (SELECT a2.status FROM attendance a2 WHERE a2.session_id = s.id AND a2.student_id = ? LIMIT 1) AS my_attendance_status' : ''}
        FROM sessions s
        LEFT JOIN users u ON u.id = s.teacher_id
        ${
          isStudent
            ? `WHERE (
                 NOT EXISTS (SELECT 1 FROM courses c0 WHERE UPPER(c0.code) = UPPER(s.course_code))
                 OR EXISTS (
                   SELECT 1 FROM enrollments e
                   JOIN courses c ON c.id = e.course_id
                   WHERE e.student_id = ? AND UPPER(c.code) = UPPER(s.course_code)
                 )
               )`
            : ''
        }
        ORDER BY FIELD(s.status, 'active', 'scheduled', 'completed', 'cancelled'), s.scheduled_at DESC`,
        isStudent ? [currentUser.id, currentUser.id] : []
      );
      return rows.map((r) => ({
        ...r,
        attendance_open: Boolean(r.attendance_open),
        scheduled_at: toIsoStringSafe(r.scheduled_at),
        created_at: toIsoStringSafe(r.created_at),
        present_count: Number(r.present_count || 0),
        doubts_count: Number(r.doubts_count || 0),
        polls_count: Number(r.polls_count || 0),
        my_attendance_status: r.my_attendance_status || null,
      }));
    }
    return fallbackStore().getAllSessions(currentUser);
  },

  async getSessionById(id) {
    if (isDbConnected()) {
      const rows = await executeQuery(
        `SELECT s.id, s.title, s.course_code, s.teacher_id, s.status, s.attendance_open, s.scheduled_at, s.created_at,
                COALESCE(u.name, 'Unknown Faculty') AS teacher_name
         FROM sessions s
         LEFT JOIN users u ON u.id = s.teacher_id
         WHERE s.id = ? LIMIT 1`,
        [id]
      );
      if (!rows[0]) return null;
      return {
        ...rows[0],
        attendance_open: Boolean(rows[0].attendance_open),
        scheduled_at: toIsoStringSafe(rows[0].scheduled_at),
        created_at: toIsoStringSafe(rows[0].created_at),
      };
    }
    return fallbackStore().getSessionById(id);
  },

  async createSession({ title, course_code, teacher_id, scheduled_at }) {
    if (isDbConnected()) {
      const formattedDate = toMysqlDatetime(scheduled_at);
      const result = await executeQuery(
        'INSERT INTO sessions (title, course_code, teacher_id, status, attendance_open, scheduled_at) VALUES (?, ?, ?, ?, 0, ?)',
        [title, course_code.toUpperCase(), teacher_id, 'scheduled', formattedDate]
      );
      return this.getSessionById(result.insertId);
    }
    return fallbackStore().createSession({ title, course_code, teacher_id, scheduled_at });
  },

  async updateSession(id, { title, course_code, scheduled_at }) {
    if (isDbConnected()) {
      const existing = await this.getSessionById(id);
      if (!existing) return null;
      const nextTitle = title && title.trim() ? title.trim() : existing.title;
      const nextCode = course_code && course_code.trim() ? course_code.trim().toUpperCase() : existing.course_code;
      const nextDate = scheduled_at ? toMysqlDatetime(scheduled_at) : toMysqlDatetime(existing.scheduled_at);
      await executeQuery(
        'UPDATE sessions SET title = ?, course_code = ?, scheduled_at = ? WHERE id = ?',
        [nextTitle, nextCode, nextDate, id]
      );
      return this.getSessionById(id);
    }
    return fallbackStore().updateSession(id, { title, course_code, scheduled_at });
  },

  async updateSessionStatus(id, status) {
    if (isDbConnected()) {
      const openFlag = status === 'active' ? 1 : status === 'completed' || status === 'cancelled' ? 0 : null;
      const result =
        openFlag !== null
          ? await executeQuery('UPDATE sessions SET status = ?, attendance_open = ? WHERE id = ?', [status, openFlag, id])
          : await executeQuery('UPDATE sessions SET status = ? WHERE id = ?', [status, id]);
      if (result.affectedRows === 0) return null;
      return this.getSessionById(id);
    }
    return fallbackStore().updateSessionStatus(id, status);
  },

  async setAttendanceWindow(id, isOpen) {
    if (isDbConnected()) {
      const flag = isOpen ? 1 : 0;
      const sql = isOpen
        ? "UPDATE sessions SET attendance_open = ?, status = IF(status = 'scheduled', 'active', status) WHERE id = ?"
        : 'UPDATE sessions SET attendance_open = ? WHERE id = ?';
      const result = await executeQuery(sql, [flag, id]);
      if (result.affectedRows === 0) return null;
      return this.getSessionById(id);
    }
    return fallbackStore().setAttendanceWindow(id, isOpen);
  },

  async deleteSession(id) {
    if (isDbConnected()) {
      const result = await executeQuery('DELETE FROM sessions WHERE id = ?', [id]);
      return result.affectedRows > 0;
    }
    const store = fallbackStore();
    const idx = store.sessions.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    store.sessions.splice(idx, 1);
    store.attendance = store.attendance.filter((a) => a.session_id !== id);
    store.attendanceAuditLogs = store.attendanceAuditLogs.filter((l) => l.session_id !== id);
    const removedPollIds = new Set(store.polls.filter((p) => p.session_id === id).map((p) => p.id));
    store.polls = store.polls.filter((p) => p.session_id !== id);
    store.pollResponses = store.pollResponses.filter((r) => !removedPollIds.has(r.poll_id));
    store.doubts = store.doubts.filter((d) => d.session_id !== id);
    const removedQuizIds = new Set(store.quizzes.filter((q) => q.session_id === id).map((q) => q.id));
    store.quizzes = store.quizzes.filter((q) => q.session_id !== id);
    store.quizSubmissions = store.quizSubmissions.filter((qs) => !removedQuizIds.has(qs.quiz_id));
    return true;
  },

  // =====================================================================
  // ATTENDANCE, SELF-CHECK-IN & AUDIT LOGS
  // =====================================================================
  async getSessionAttendance(sessionId) {
    if (isDbConnected()) {
      const rows = await executeQuery(
        `SELECT
           u.id AS student_id, u.name, u.email, u.roll_no, u.department,
           COALESCE(a.status, 'unmarked') AS status, a.marked_at
         FROM users u
         LEFT JOIN attendance a ON a.student_id = u.id AND a.session_id = ?
         WHERE u.role = 'student'
         ORDER BY u.name ASC`,
        [sessionId]
      );
      return rows.map((r) => ({
        ...r,
        marked_at: toIsoStringSafe(r.marked_at),
      }));
    }
    return fallbackStore().getSessionAttendance(sessionId);
  },

  async markAttendance(sessionId, studentId, status, changedBy = null, reason = null) {
    if (isDbConnected()) {
      const session = await this.getSessionById(sessionId);
      if (!session) throw new Error('Session not found');

      const student = await this.findUserById(studentId);
      if (!student || student.role !== 'student') throw new Error('Valid student ID required');

      const existingRows = await executeQuery(
        'SELECT id, status FROM attendance WHERE session_id = ? AND student_id = ? LIMIT 1',
        [sessionId, studentId]
      );
      const prevStatus = existingRows[0]?.status || null;

      await executeQuery(
        `INSERT INTO attendance (session_id, student_id, status)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE status = VALUES(status), marked_at = CURRENT_TIMESTAMP`,
        [sessionId, studentId, status]
      );

      if (prevStatus && prevStatus !== status && changedBy) {
        try {
          await executeQuery(
            'INSERT INTO attendance_audit_logs (session_id, student_id, previous_status, new_status, changed_by, reason) VALUES (?, ?, ?, ?, ?, ?)',
            [sessionId, studentId, prevStatus, status, changedBy, reason || 'Faculty attendance update']
          );
        } catch {
          // Graceful if table not migrated yet
        }
      }

      const rows = await executeQuery(
        'SELECT id, session_id, student_id, status, marked_at FROM attendance WHERE session_id = ? AND student_id = ? LIMIT 1',
        [sessionId, studentId]
      );
      return {
        ...rows[0],
        marked_at: toIsoStringSafe(rows[0].marked_at),
      };
    }
    return fallbackStore().markAttendance(sessionId, studentId, status, changedBy, reason);
  },

  async checkInAttendance(sessionId, studentId) {
    if (isDbConnected()) {
      const session = await this.getSessionById(sessionId);
      if (!session) throw new Error('Session not found');
      if (session.status !== 'active' || !session.attendance_open) {
        const err = new Error('Attendance check-in is not currently open for this session.');
        err.status = 400;
        throw err;
      }

      // Verify course enrollment if course exists in courses table
      const courseRows = await executeQuery(
        'SELECT id FROM courses WHERE UPPER(code) = UPPER(?) LIMIT 1',
        [session.course_code]
      );
      if (courseRows[0]) {
        const enrolled = await executeQuery(
          'SELECT id FROM enrollments WHERE course_id = ? AND student_id = ? LIMIT 1',
          [courseRows[0].id, studentId]
        );
        if (enrolled.length === 0) {
          const err = new Error('You are not enrolled in this course.');
          err.status = 403;
          throw err;
        }
      }

      const existing = await executeQuery(
        'SELECT id, status FROM attendance WHERE session_id = ? AND student_id = ? LIMIT 1',
        [sessionId, studentId]
      );
      if (existing.length > 0) {
        const err = new Error(`Attendance already recorded as '${existing[0].status}' for this session.`);
        err.status = 409;
        throw err;
      }

      const res = await executeQuery(
        "INSERT INTO attendance (session_id, student_id, status) VALUES (?, ?, 'present')",
        [sessionId, studentId]
      );
      return {
        id: res.insertId,
        session_id: sessionId,
        student_id: studentId,
        status: 'present',
        marked_at: new Date().toISOString(),
      };
    }
    return fallbackStore().checkInAttendance(sessionId, studentId);
  },

  async batchMarkAttendance(sessionId, updates, changedBy = null) {
    if (isDbConnected()) {
      const session = await this.getSessionById(sessionId);
      if (!session) throw new Error('Session not found');

      const conn = await getTransactionConnection();
      let count = 0;
      try {
        await conn.beginTransaction();
        for (const item of updates) {
          const sid = parseInt(item.studentId, 10);
          if (Number.isInteger(sid) && sid > 0 && ['present', 'absent', 'late'].includes(item.status)) {
            const [prev] = await conn.execute(
              'SELECT status FROM attendance WHERE session_id = ? AND student_id = ? LIMIT 1',
              [sessionId, sid]
            );
            await conn.execute(
              `INSERT INTO attendance (session_id, student_id, status)
               VALUES (?, ?, ?)
               ON DUPLICATE KEY UPDATE status = VALUES(status), marked_at = CURRENT_TIMESTAMP`,
              [sessionId, sid, item.status]
            );
            if (prev[0] && prev[0].status !== item.status && changedBy) {
              await conn.execute(
                'INSERT INTO attendance_audit_logs (session_id, student_id, previous_status, new_status, changed_by, reason) VALUES (?, ?, ?, ?, ?, ?)',
                [sessionId, sid, prev[0].status, item.status, changedBy, 'Batch attendance update']
              );
            }
            count += 1;
          }
        }
        await conn.commit();
        return count;
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }

    const store = fallbackStore();
    let count = 0;
    for (const item of updates) {
      const sid = parseInt(item.studentId, 10);
      if (Number.isInteger(sid) && sid > 0 && ['present', 'absent', 'late'].includes(item.status)) {
        store.markAttendance(sessionId, sid, item.status, changedBy, 'Batch attendance update');
        count += 1;
      }
    }
    return count;
  },

  async getAttendanceAuditLogs(sessionId) {
    if (isDbConnected()) {
      const rows = await executeQuery(
        `SELECT l.id, l.session_id, l.student_id, l.previous_status, l.new_status, l.changed_by, l.reason, l.changed_at,
                COALESCE(st.name, 'Student') AS student_name, st.roll_no AS student_roll_no,
                COALESCE(fc.name, 'Faculty') AS changed_by_name
         FROM attendance_audit_logs l
         LEFT JOIN users st ON st.id = l.student_id
         LEFT JOIN users fc ON fc.id = l.changed_by
         WHERE l.session_id = ?
         ORDER BY l.changed_at DESC
         LIMIT 50`,
        [sessionId]
      );
      return rows.map((r) => ({ ...r, changed_at: toIsoStringSafe(r.changed_at) }));
    }
    return fallbackStore().getAttendanceAuditLogs(sessionId);
  },

  async getStudentAttendanceStats(studentId) {
    if (isDbConnected()) {
      const enrolledSessRows = await executeQuery(
        `SELECT s.id
         FROM sessions s
         WHERE s.status IN ('completed', 'active')
           AND (
             NOT EXISTS (SELECT 1 FROM courses c0 WHERE UPPER(c0.code) = UPPER(s.course_code))
             OR EXISTS (
               SELECT 1 FROM enrollments e
               JOIN courses c ON c.id = e.course_id
               WHERE e.student_id = ? AND UPPER(c.code) = UPPER(s.course_code)
             )
           )`,
        [studentId]
      );
      const eligibleIds = new Set(enrolledSessRows.map((r) => r.id));
      const totalSessions = enrolledSessRows.length;

      const records = await executeQuery(
        `SELECT a.session_id, a.status, a.marked_at, s.title, s.course_code, s.scheduled_at
         FROM attendance a
         JOIN sessions s ON s.id = a.session_id
         WHERE a.student_id = ?
         ORDER BY s.scheduled_at DESC`,
        [studentId]
      );

      const eligibleRecords = records.filter((r) => eligibleIds.has(r.session_id));
      const presentCount = eligibleRecords.filter((r) => r.status === 'present').length;
      const lateCount = eligibleRecords.filter((r) => r.status === 'late').length;
      const absentCount = eligibleRecords.filter((r) => r.status === 'absent').length;

      const effectivePresent = presentCount + lateCount * 0.8;
      const percentage =
        totalSessions > 0 ? Math.min(100, Math.round((effectivePresent / totalSessions) * 100)) : 100;

      const sessionHistory = records.map((r) => ({
        session_id: r.session_id,
        title: r.title,
        course_code: r.course_code,
        date: toIsoStringSafe(r.scheduled_at || r.marked_at),
        status: r.status,
        marked_at: toIsoStringSafe(r.marked_at),
      }));

      return {
        totalSessions,
        presentCount,
        lateCount,
        absentCount,
        percentage,
        isEligible: percentage >= 75,
        sessionHistory,
      };
    }
    return fallbackStore().getStudentAttendanceStats(studentId);
  },

  // =====================================================================
  // POLLS
  // =====================================================================
  async getPollById(pollId) {
    if (isDbConnected()) {
      const rows = await executeQuery(
        'SELECT id, session_id, question, options, is_active, created_by, created_at FROM polls WHERE id = ? LIMIT 1',
        [pollId]
      );
      if (!rows[0]) return null;
      return {
        ...rows[0],
        options: parseJsonColumn(rows[0].options, []),
        is_active: Boolean(rows[0].is_active),
        created_at: toIsoStringSafe(rows[0].created_at),
      };
    }
    return fallbackStore().getPollById(pollId);
  },

  async getSessionPolls(sessionId, currentUserId) {
    if (isDbConnected()) {
      const polls = await executeQuery(
        'SELECT id, session_id, question, options, is_active, created_by, created_at FROM polls WHERE session_id = ? ORDER BY created_at DESC',
        [sessionId]
      );

      const enriched = [];
      for (const poll of polls) {
        const options = parseJsonColumn(poll.options, []);
        const responses = await executeQuery(
          'SELECT id, poll_id, student_id, response, created_at FROM poll_responses WHERE poll_id = ?',
          [poll.id]
        );
        const totalResponses = responses.length;

        const optionCounts = {};
        options.forEach((opt) => {
          optionCounts[opt] = 0;
        });
        responses.forEach((r) => {
          optionCounts[r.response] = (optionCounts[r.response] || 0) + 1;
        });

        const breakdown = options.map((opt) => {
          const count = optionCounts[opt] || 0;
          const percentage = totalResponses > 0 ? Math.round((count / totalResponses) * 100) : 0;
          return { option: opt, votes: count, percentage };
        });

        const userResponse = currentUserId
          ? responses.find((r) => r.student_id === currentUserId)
          : null;

        enriched.push({
          id: poll.id,
          session_id: poll.session_id,
          question: poll.question,
          options,
          is_active: Boolean(poll.is_active),
          created_at: toIsoStringSafe(poll.created_at),
          total_votes: totalResponses,
          breakdown,
          has_voted: Boolean(userResponse),
          user_choice: userResponse ? userResponse.response : null,
        });
      }
      return enriched;
    }
    return fallbackStore().getSessionPolls(sessionId, currentUserId);
  },

  async createPoll({ session_id, question, options, created_by }) {
    if (isDbConnected()) {
      const session = await this.getSessionById(session_id);
      if (!session) throw new Error('Session not found');

      const result = await executeQuery(
        'INSERT INTO polls (session_id, question, options, is_active, created_by) VALUES (?, ?, ?, 1, ?)',
        [session_id, question, JSON.stringify(options), created_by]
      );
      return this.getPollById(result.insertId);
    }
    return fallbackStore().createPoll({ session_id, question, options, created_by });
  },

  async recordPollResponse(pollId, studentId, response) {
    if (isDbConnected()) {
      const pollRows = await executeQuery(
        'SELECT id, session_id, options, is_active FROM polls WHERE id = ? LIMIT 1',
        [pollId]
      );
      const poll = pollRows[0];
      if (!poll) throw new Error('Poll not found');
      if (!poll.is_active) throw new Error('This poll is closed');

      const options = parseJsonColumn(poll.options, []);
      if (!options.includes(response)) throw new Error('Invalid option selected');

      const existing = await executeQuery(
        'SELECT id FROM poll_responses WHERE poll_id = ? AND student_id = ? LIMIT 1',
        [pollId, studentId]
      );
      if (existing.length > 0) {
        throw new Error('You have already submitted a response for this poll');
      }

      const result = await executeQuery(
        'INSERT INTO poll_responses (poll_id, student_id, response) VALUES (?, ?, ?)',
        [pollId, studentId, response]
      );
      return {
        id: result.insertId,
        poll_id: pollId,
        session_id: poll.session_id,
        student_id: studentId,
        response,
        created_at: new Date().toISOString(),
      };
    }
    return fallbackStore().recordPollResponse(pollId, studentId, response);
  },

  async setPollStatus(pollId, isActive) {
    if (isDbConnected()) {
      const result = await executeQuery('UPDATE polls SET is_active = ? WHERE id = ?', [isActive ? 1 : 0, pollId]);
      if (result.affectedRows === 0) return null;
      return this.getPollById(pollId);
    }
    return fallbackStore().setPollStatus(pollId, isActive);
  },

  async closePoll(pollId) {
    const updated = await this.setPollStatus(pollId, false);
    return Boolean(updated);
  },

  async deletePoll(pollId) {
    if (isDbConnected()) {
      const existing = await this.getPollById(pollId);
      if (!existing) return null;
      await executeQuery('DELETE FROM polls WHERE id = ?', [pollId]);
      return existing;
    }
    return fallbackStore().deletePoll(pollId);
  },

  // =====================================================================
  // DOUBTS
  // =====================================================================
  async getSessionDoubts(sessionId) {
    if (isDbConnected()) {
      const rows = await executeQuery(
        `SELECT d.id, d.session_id, d.student_id, d.question, d.is_resolved, d.answer, d.resolved_at, d.created_at,
                COALESCE(u.name, 'Student') AS student_name
         FROM doubts d
         LEFT JOIN users u ON u.id = d.student_id
         WHERE d.session_id = ?
         ORDER BY d.is_resolved ASC, d.created_at DESC`,
        [sessionId]
      );
      return rows.map((d) => ({
        ...d,
        is_resolved: Boolean(d.is_resolved),
        resolved_at: toIsoStringSafe(d.resolved_at),
        created_at: toIsoStringSafe(d.created_at),
      }));
    }
    return fallbackStore().getSessionDoubts(sessionId);
  },

  async createDoubt(sessionId, studentId, question) {
    if (isDbConnected()) {
      const session = await this.getSessionById(sessionId);
      if (!session) throw new Error('Session not found');

      const result = await executeQuery(
        'INSERT INTO doubts (session_id, student_id, question, is_resolved) VALUES (?, ?, ?, 0)',
        [sessionId, studentId, question]
      );
      const rows = await executeQuery(
        'SELECT id, session_id, student_id, question, is_resolved, answer, resolved_at, created_at FROM doubts WHERE id = ? LIMIT 1',
        [result.insertId]
      );
      const d = rows[0];
      return {
        ...d,
        is_resolved: Boolean(d.is_resolved),
        resolved_at: toIsoStringSafe(d.resolved_at),
        created_at: toIsoStringSafe(d.created_at),
      };
    }
    return fallbackStore().createDoubt(sessionId, studentId, question);
  },

  async resolveDoubt(doubtId, answer) {
    if (isDbConnected()) {
      const result = await executeQuery(
        'UPDATE doubts SET is_resolved = 1, answer = COALESCE(?, answer), resolved_at = CURRENT_TIMESTAMP WHERE id = ?',
        [answer || null, doubtId]
      );
      if (result.affectedRows === 0) throw new Error('Doubt not found');

      const rows = await executeQuery(
        'SELECT id, session_id, student_id, question, is_resolved, answer, resolved_at, created_at FROM doubts WHERE id = ? LIMIT 1',
        [doubtId]
      );
      const d = rows[0];
      return {
        ...d,
        is_resolved: Boolean(d.is_resolved),
        resolved_at: toIsoStringSafe(d.resolved_at),
        created_at: toIsoStringSafe(d.created_at),
      };
    }
    return fallbackStore().resolveDoubt(doubtId, answer);
  },

  // =====================================================================
  // QUIZZES (END-TO-END WITH ANTI-CHEAT, PUBLISH/CLOSE & RESULTS)
  // =====================================================================
  async getQuizById(quizId) {
    if (isDbConnected()) {
      const rows = await executeQuery(
        'SELECT id, session_id, title, description, time_limit_minutes, is_active, created_by, created_at FROM quizzes WHERE id = ? LIMIT 1',
        [quizId]
      );
      if (!rows[0]) return null;
      return {
        ...rows[0],
        is_active: Boolean(rows[0].is_active),
        created_at: toIsoStringSafe(rows[0].created_at),
      };
    }
    return fallbackStore().getQuizById(quizId);
  },

  async getSessionQuizzes(sessionId, currentUser) {
    const studentId = typeof currentUser === 'object' && currentUser ? currentUser.id : currentUser;
    const isTeacher = typeof currentUser === 'object' && currentUser?.role === 'teacher';

    if (isDbConnected()) {
      const quizzes = await executeQuery(
        'SELECT id, session_id, title, description, time_limit_minutes, is_active, created_by, created_at FROM quizzes WHERE session_id = ? ORDER BY created_at DESC',
        [sessionId]
      );

      const enriched = [];
      for (const q of quizzes) {
        const [questions, allSubs] = await Promise.all([
          executeQuery(
            'SELECT id, quiz_id, question, options, correct_option, points FROM quiz_questions WHERE quiz_id = ? ORDER BY id ASC',
            [q.id]
          ),
          executeQuery(
            'SELECT id, quiz_id, student_id, score, total_points, answers, submitted_at FROM quiz_submissions WHERE quiz_id = ?',
            [q.id]
          ),
        ]);

        const subRow = !isTeacher && studentId ? allSubs.find((s) => s.student_id === studentId) : null;
        const submission = subRow
          ? {
              score: subRow.score,
              total_points: subRow.total_points,
              percentage: subRow.total_points > 0 ? Math.round((subRow.score / subRow.total_points) * 100) : 0,
              submitted_at: toIsoStringSafe(subRow.submitted_at),
              answers: parseJsonColumn(subRow.answers, {}),
            }
          : null;

        const totalPoints = questions.reduce((sum, item) => sum + Number(item.points || 0), 0);
        const avgPercent =
          allSubs.length > 0 && totalPoints > 0
            ? Math.round(
                (allSubs.reduce((sum, s) => sum + Number(s.score || 0), 0) / (allSubs.length * totalPoints)) * 100
              )
            : 0;

        const sanitizedQuestions = questions.map((ques) => ({
          id: ques.id,
          question: ques.question,
          options: parseJsonColumn(ques.options, []),
          points: ques.points,
          correct_option: isTeacher || submission ? ques.correct_option : undefined,
        }));

        enriched.push({
          id: q.id,
          session_id: q.session_id,
          title: q.title,
          description: q.description,
          time_limit_minutes: q.time_limit_minutes,
          is_active: Boolean(q.is_active),
          created_at: toIsoStringSafe(q.created_at),
          question_count: questions.length,
          total_points: totalPoints,
          attempts_count: allSubs.length,
          average_score_percent: avgPercent,
          questions: sanitizedQuestions,
          submission,
        });
      }
      return enriched;
    }
    return fallbackStore().getSessionQuizzes(sessionId, currentUser);
  },

  async createQuiz({ session_id, title, description, time_limit_minutes, created_by, questions }) {
    if (isDbConnected()) {
      const session = await this.getSessionById(session_id);
      if (!session) throw new Error('Session not found');

      const conn = await getTransactionConnection();
      try {
        await conn.beginTransaction();
        const [quizResult] = await conn.execute(
          'INSERT INTO quizzes (session_id, title, description, time_limit_minutes, is_active, created_by) VALUES (?, ?, ?, ?, 1, ?)',
          [session_id, title, description || '', time_limit_minutes || 10, created_by]
        );
        const quizId = quizResult.insertId;

        const insertedQuestions = [];
        for (const q of questions) {
          const [qRes] = await conn.execute(
            'INSERT INTO quiz_questions (quiz_id, question, options, correct_option, points) VALUES (?, ?, ?, ?, ?)',
            [quizId, q.question.trim(), JSON.stringify(q.options.map((o) => String(o).trim())), Number(q.correct_option), Number(q.points) || 10]
          );
          insertedQuestions.push({
            id: qRes.insertId,
            quiz_id: quizId,
            question: q.question.trim(),
            options: q.options.map((o) => String(o).trim()),
            correct_option: Number(q.correct_option),
            points: Number(q.points) || 10,
          });
        }

        await conn.commit();
        return {
          id: quizId,
          session_id,
          title,
          description: description || '',
          time_limit_minutes: time_limit_minutes || 10,
          is_active: true,
          created_by,
          created_at: new Date().toISOString(),
          questions: insertedQuestions,
        };
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }
    return fallbackStore().createQuiz({ session_id, title, description, time_limit_minutes, created_by, questions });
  },

  async setQuizStatus(quizId, isActive) {
    if (isDbConnected()) {
      const result = await executeQuery('UPDATE quizzes SET is_active = ? WHERE id = ?', [isActive ? 1 : 0, quizId]);
      if (result.affectedRows === 0) return null;
      return this.getQuizById(quizId);
    }
    return fallbackStore().setQuizStatus(quizId, isActive);
  },

  async deleteQuiz(quizId) {
    if (isDbConnected()) {
      const existing = await this.getQuizById(quizId);
      if (!existing) return null;
      await executeQuery('DELETE FROM quizzes WHERE id = ?', [quizId]);
      return existing;
    }
    return fallbackStore().deleteQuiz(quizId);
  },

  async getQuizResults(quizId) {
    if (isDbConnected()) {
      const quiz = await this.getQuizById(quizId);
      if (!quiz) return null;
      const [qRows, subRows] = await Promise.all([
        executeQuery('SELECT points FROM quiz_questions WHERE quiz_id = ?', [quizId]),
        executeQuery(
          `SELECT s.id, s.student_id, s.score, s.total_points, s.submitted_at,
                  COALESCE(u.name, 'Student') AS student_name, u.email AS student_email, u.roll_no AS student_roll_no
           FROM quiz_submissions s
           LEFT JOIN users u ON u.id = s.student_id
           WHERE s.quiz_id = ?
           ORDER BY s.score DESC, s.submitted_at ASC`,
          [quizId]
        ),
      ]);
      const totalPoints = qRows.reduce((sum, r) => sum + Number(r.points || 0), 0);
      const results = subRows.map((r) => ({
        ...r,
        percentage: r.total_points > 0 ? Math.round((r.score / r.total_points) * 100) : 0,
        submitted_at: toIsoStringSafe(r.submitted_at),
      }));
      const avgPercent =
        results.length > 0
          ? Math.round(results.reduce((sum, r) => sum + r.percentage, 0) / results.length)
          : 0;
      return {
        quiz: {
          ...quiz,
          total_points: totalPoints,
          question_count: qRows.length,
        },
        attemptsCount: results.length,
        averageScorePercent: avgPercent,
        results,
      };
    }
    return fallbackStore().getQuizResults(quizId);
  },

  async submitQuizAnswers(quizId, studentId, answers) {
    if (isDbConnected()) {
      const quizRows = await executeQuery('SELECT id, session_id, is_active FROM quizzes WHERE id = ? LIMIT 1', [quizId]);
      if (!quizRows[0]) {
        const err = new Error('Quiz not found');
        err.status = 404;
        throw err;
      }
      if (!quizRows[0].is_active) {
        const err = new Error('This quiz is closed and no longer accepting submissions.');
        err.status = 400;
        throw err;
      }

      const access = await this.canUserAccessSession({ id: studentId, role: 'student' }, quizRows[0].session_id);
      if (!access.allowed) {
        const err = new Error(access.reason || 'Not enrolled in this course.');
        err.status = 403;
        throw err;
      }

      const existing = await executeQuery(
        'SELECT id FROM quiz_submissions WHERE quiz_id = ? AND student_id = ? LIMIT 1',
        [quizId, studentId]
      );
      if (existing.length > 0) {
        const err = new Error('You have already submitted this quiz.');
        err.status = 409;
        throw err;
      }

      const questions = await executeQuery(
        'SELECT id, correct_option, points FROM quiz_questions WHERE quiz_id = ?',
        [quizId]
      );

      let totalScore = 0;
      let totalPoints = 0;
      const questionFeedback = [];
      for (const q of questions) {
        totalPoints += Number(q.points || 0);
        const chosen = answers[q.id] !== undefined ? Number(answers[q.id]) : null;
        const isCorrect = chosen !== null && chosen === Number(q.correct_option);
        if (isCorrect) totalScore += Number(q.points || 0);
        questionFeedback.push({
          question_id: q.id,
          chosen_option: chosen,
          correct_option: q.correct_option,
          is_correct: isCorrect,
          points_earned: isCorrect ? Number(q.points || 0) : 0,
        });
      }

      const result = await executeQuery(
        'INSERT INTO quiz_submissions (quiz_id, student_id, score, total_points, answers) VALUES (?, ?, ?, ?, ?)',
        [quizId, studentId, totalScore, totalPoints, JSON.stringify(answers)]
      );

      return {
        id: result.insertId,
        quiz_id: quizId,
        session_id: quizRows[0].session_id,
        student_id: studentId,
        score: totalScore,
        total_points: totalPoints,
        percentage: totalPoints > 0 ? Math.round((totalScore / totalPoints) * 100) : 0,
        answers,
        feedback: questionFeedback,
        submitted_at: new Date().toISOString(),
      };
    }
    return fallbackStore().submitQuizAnswers(quizId, studentId, answers);
  },

  // =====================================================================
  // GSS302 SYLLABUS MAPPING
  // =====================================================================
  async getSyllabusMappings() {
    if (isDbConnected()) {
      const rows = await executeQuery(
        `SELECT m.id, m.course_code, m.module_number, m.module_title, m.unit_name, m.topic,
                m.session_id, m.learning_outcome, m.student_activity, m.module_route, m.is_completed,
                m.updated_at, m.created_at, s.title AS session_title, s.status AS session_status
         FROM syllabus_mappings m
         LEFT JOIN sessions s ON s.id = m.session_id
         ORDER BY m.module_number ASC`
      );
      const items = rows.map((r) => ({
        ...r,
        is_completed: Boolean(r.is_completed),
        updated_at: toIsoStringSafe(r.updated_at),
        created_at: toIsoStringSafe(r.created_at),
      }));
      const completedCount = items.filter((i) => i.is_completed).length;
      const progressPercent = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;
      return { items, totalCount: items.length, completedCount, progressPercent };
    }
    return fallbackStore().getSyllabusMappings();
  },

  async toggleSyllabusTopic(id, isCompleted) {
    if (isDbConnected()) {
      const result = await executeQuery(
        'UPDATE syllabus_mappings SET is_completed = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [isCompleted ? 1 : 0, id]
      );
      if (result.affectedRows === 0) return null;
      const rows = await executeQuery('SELECT * FROM syllabus_mappings WHERE id = ? LIMIT 1', [id]);
      return rows[0]
        ? { ...rows[0], is_completed: Boolean(rows[0].is_completed), updated_at: toIsoStringSafe(rows[0].updated_at) }
        : null;
    }
    return fallbackStore().toggleSyllabusTopic(id, isCompleted);
  },

  // =====================================================================
  // LEARNING ANALYTICS (FACULTY OVERVIEW & STUDENT INSIGHTS)
  // =====================================================================
  async getAnalyticsOverview() {
    if (isDbConnected()) {
      const [students, courses, enrollments, sessions, attendance, doubts, polls, pollResponses, syllabus] =
        await Promise.all([
          executeQuery("SELECT id, name, email, roll_no FROM users WHERE role = 'student' ORDER BY name ASC"),
          executeQuery('SELECT id, code, title FROM courses ORDER BY code ASC'),
          executeQuery('SELECT course_id, student_id FROM enrollments'),
          executeQuery('SELECT id, title, course_code, status, scheduled_at FROM sessions ORDER BY scheduled_at DESC'),
          executeQuery('SELECT session_id, student_id, status FROM attendance'),
          executeQuery('SELECT id, session_id, is_resolved FROM doubts'),
          executeQuery('SELECT id, session_id FROM polls'),
          executeQuery('SELECT id, poll_id FROM poll_responses'),
          this.getSyllabusMappings(),
        ]);

      const totalAttendanceMarks = attendance.length;
      const presentMarks = attendance.filter((a) => a.status === 'present').length;
      const lateMarks = attendance.filter((a) => a.status === 'late').length;
      const overallAttendanceRate =
        totalAttendanceMarks > 0
          ? Math.round(((presentMarks + lateMarks * 0.8) / totalAttendanceMarks) * 100)
          : 0;

      const studentRiskList = [];
      for (const student of students) {
        const stStats = await this.getStudentAttendanceStats(student.id);
        studentRiskList.push({
          id: student.id,
          name: student.name,
          email: student.email,
          roll_no: student.roll_no || null,
          percentage: stStats.percentage,
          isAtRisk: stStats.percentage < 75,
          attended: stStats.presentCount,
          total: stStats.totalSessions,
        });
      }

      const sessionTrends = sessions.map((s) => {
        const records = attendance.filter((a) => a.session_id === s.id);
        const present = records.filter((a) => a.status === 'present').length;
        const late = records.filter((a) => a.status === 'late').length;
        const absent = records.filter((a) => a.status === 'absent').length;
        const sDoubts = doubts.filter((d) => d.session_id === s.id).length;
        const sPollIds = new Set(polls.filter((p) => p.session_id === s.id).map((p) => p.id));
        const sPollVotes = pollResponses.filter((r) => sPollIds.has(r.poll_id)).length;
        const dateStr = toIsoStringSafe(s.scheduled_at)?.split('T')[0] || '';

        return {
          id: s.id,
          title: s.title,
          course_code: s.course_code,
          date: dateStr,
          present,
          late,
          absent,
          totalMarked: records.length,
          attendanceRate: records.length > 0 ? Math.round(((present + late * 0.8) / records.length) * 100) : 0,
          doubts: sDoubts,
          pollVotes: sPollVotes,
        };
      });

      const courseStats = courses.map((c) => {
        const cSessions = sessions.filter((s) => s.course_code.toUpperCase() === c.code.toUpperCase());
        const cSessionIds = new Set(cSessions.map((s) => s.id));
        const cAtt = attendance.filter((a) => cSessionIds.has(a.session_id));
        const cPres = cAtt.filter((a) => a.status === 'present').length;
        const cLate = cAtt.filter((a) => a.status === 'late').length;
        const attendanceRate = cAtt.length > 0 ? Math.round(((cPres + cLate * 0.8) / cAtt.length) * 100) : 0;
        const cPolls = polls.filter((p) => cSessionIds.has(p.session_id));
        const cPollIds = new Set(cPolls.map((p) => p.id));
        const cVotes = pollResponses.filter((r) => cPollIds.has(r.poll_id)).length;
        const cDoubts = doubts.filter((d) => cSessionIds.has(d.session_id)).length;
        const enrolledStudents = enrollments.filter((e) => e.course_id === c.id).length;

        return {
          id: c.id,
          code: c.code,
          title: c.title,
          enrolledStudents,
          sessionsCount: cSessions.length,
          attendanceRate,
          pollsCount: cPolls.length,
          pollVotes: cVotes,
          doubtsCount: cDoubts,
        };
      });

      const totalDoubts = doubts.length;
      const resolvedDoubts = doubts.filter((d) => Boolean(d.is_resolved)).length;
      const doubtResolutionRate = totalDoubts > 0 ? Math.round((resolvedDoubts / totalDoubts) * 100) : 0;

      const totalPolls = polls.length;
      const totalResponses = pollResponses.length;
      const avgResponsesPerPoll = totalPolls > 0 ? (totalResponses / totalPolls).toFixed(1) : '0';

      const maxPossibleVotes = totalPolls * Math.max(1, students.length);
      const pollParticipationRate =
        totalPolls > 0 && students.length > 0 ? Math.min(100, Math.round((totalResponses / maxPossibleVotes) * 100)) : 0;

      const engagementRate = Math.round(
        overallAttendanceRate * 0.5 + pollParticipationRate * 0.3 + doubtResolutionRate * 0.2
      );

      const [quizRows, quizSubRows] = await Promise.all([
        executeQuery('SELECT id FROM quizzes'),
        executeQuery('SELECT score, total_points FROM quiz_submissions'),
      ]);
      const totalQuizzes = quizRows.length;
      const totalQuizAttempts = quizSubRows.length;
      const avgQuizScorePercent =
        totalQuizAttempts > 0
          ? Math.round(
              quizSubRows.reduce(
                (sum, s) => sum + (s.total_points > 0 ? (Number(s.score) / Number(s.total_points)) * 100 : 0),
                0
              ) / totalQuizAttempts
            )
          : 0;

      return {
        totalStudents: students.length,
        totalCourses: courses.length,
        totalSessions: sessions.length,
        activeSessions: sessions.filter((s) => s.status === 'active').length,
        overallAttendanceRate,
        engagementRate,
        pollParticipationRate,
        doubtResolutionRate,
        totalDoubts,
        resolvedDoubts,
        totalPolls,
        totalResponses,
        avgResponsesPerPoll,
        totalQuizzes,
        totalQuizAttempts,
        avgQuizScorePercent,
        syllabusProgress: syllabus.progressPercent,
        studentRiskList,
        sessionTrends,
        courseStats,
      };
    }
    return fallbackStore().getAnalyticsOverview();
  },

  async getStudentInsights(studentId) {
    if (isDbConnected()) {
      const [attendance, allCourses, myDoubtRows, myVoteRows, myQuizRows, syllabus] = await Promise.all([
        this.getStudentAttendanceStats(studentId),
        this.getAllCourses(studentId),
        executeQuery(
          `SELECT d.id, d.session_id, d.question, d.is_resolved, d.answer, d.resolved_at, d.created_at,
                  s.course_code, s.title AS session_title
           FROM doubts d
           LEFT JOIN sessions s ON s.id = d.session_id
           WHERE d.student_id = ?
           ORDER BY d.created_at DESC`,
          [studentId]
        ),
        executeQuery(
          `SELECT r.poll_id, r.response AS choice, r.created_at AS voted_at,
                  p.question, s.course_code
           FROM poll_responses r
           JOIN polls p ON p.id = r.poll_id
           LEFT JOIN sessions s ON s.id = p.session_id
           WHERE r.student_id = ?
           ORDER BY r.created_at DESC`,
          [studentId]
        ),
        executeQuery(
          `SELECT qs.quiz_id, qs.score, qs.total_points, qs.submitted_at,
                  q.title, s.course_code
           FROM quiz_submissions qs
           JOIN quizzes q ON q.id = qs.quiz_id
           LEFT JOIN sessions s ON s.id = q.session_id
           WHERE qs.student_id = ?
           ORDER BY qs.submitted_at DESC`,
          [studentId]
        ),
        this.getSyllabusMappings(),
      ]);

      const enrolledCourses = allCourses.filter((c) => c.is_enrolled);
      const availableCourses = allCourses.filter((c) => !c.is_enrolled);
      const pollRows = await executeQuery('SELECT COUNT(*) AS cnt FROM polls');
      const availablePollsCount = Number(pollRows[0]?.cnt || 0);

      const myDoubts = myDoubtRows.map((d) => ({
        ...d,
        is_resolved: Boolean(d.is_resolved),
        resolved_at: toIsoStringSafe(d.resolved_at),
        created_at: toIsoStringSafe(d.created_at),
      }));
      const pollHistory = myVoteRows.map((r) => ({
        ...r,
        voted_at: toIsoStringSafe(r.voted_at),
      }));
      const quizHistory = myQuizRows.map((r) => ({
        quiz_id: r.quiz_id,
        title: r.title,
        course_code: r.course_code || '',
        score: Number(r.score || 0),
        total_points: Number(r.total_points || 0),
        percentage: Number(r.total_points) > 0 ? Math.round((Number(r.score) / Number(r.total_points)) * 100) : 0,
        submitted_at: toIsoStringSafe(r.submitted_at),
      }));
      const avgMyQuizScorePercent =
        quizHistory.length > 0
          ? Math.round(quizHistory.reduce((sum, q) => sum + q.percentage, 0) / quizHistory.length)
          : 0;

      const pollParticipationRate =
        availablePollsCount > 0 ? Math.min(100, Math.round((pollHistory.length / availablePollsCount) * 100)) : 0;
      const personalEngagementScore = Math.round(attendance.percentage * 0.6 + pollParticipationRate * 0.4);

      return {
        attendance,
        enrolledCourses,
        availableCourses,
        myDoubtsCount: myDoubts.length,
        myResolvedDoubtsCount: myDoubts.filter((d) => d.is_resolved).length,
        myDoubts,
        myPollVotesCount: pollHistory.length,
        availablePollsCount,
        pollParticipationRate,
        pollHistory,
        myQuizAttemptsCount: quizHistory.length,
        avgMyQuizScorePercent,
        quizHistory,
        personalEngagementScore,
        syllabus,
      };
    }
    return fallbackStore().getStudentInsights(studentId);
  },
};
