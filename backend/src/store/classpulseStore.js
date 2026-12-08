/**
 * ClassPulse Relational Data Store (ES6 JavaScript)
 * Mirrors all 13 MySQL classpulse_db tables with relational constraints,
 * unique keys, foreign-key cascade behaviors, audit logs, and aggregations.
 */

import bcrypt from 'bcryptjs';

class ClasspulseStore {
  constructor() {
    this.users = [];
    this.courses = [];
    this.enrollments = [];
    this.sessions = [];
    this.attendance = [];
    this.attendanceAuditLogs = [];
    this.polls = [];
    this.pollResponses = [];
    this.doubts = [];
    this.quizzes = [];
    this.quizSubmissions = [];
    this.syllabusMappings = [];
    this.emailVerificationOtps = [];
    this.facultyInvitations = [];

    this.nextUserId = 1;
    this.nextCourseId = 1;
    this.nextEnrollmentId = 1;
    this.nextSessionId = 1;
    this.nextAttendanceId = 1;
    this.nextAuditId = 1;
    this.nextPollId = 1;
    this.nextResponseId = 1;
    this.nextDoubtId = 1;
    this.nextQuizId = 1;
    this.nextQuestionId = 1;
    this.nextSubmissionId = 1;
    this.nextSyllabusId = 1;
    this.nextOtpId = 1;
    this.nextInviteId = 1;

    this.seedInitialData();
  }

  seedInitialData() {
    const passwordHash = bcrypt.hashSync('Password@123', 10);
    const now = new Date();
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const tomorrow = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000).toISOString();

    // 1. Users (Seeded demo institutional accounts are pre-verified for demo/viva access)
    const verifiedAt = new Date(now.getTime() - 10 * 24 * 3600000).toISOString();
    this.users = [
      {
        id: this.nextUserId++,
        name: 'Dr. Rajesh Sharma',
        email: 'rajesh.sharma@college.edu',
        password_hash: passwordHash,
        role: 'teacher',
        department: 'Computer Science & Engineering (AI/ML)',
        roll_no: 'FAC-CSE-042',
        email_verified: true,
        account_status: 'active',
        email_verified_at: verifiedAt,
        token_version: 1,
        created_at: new Date(now.getTime() - 30 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextUserId++,
        name: 'Prof. Ananya Iyer',
        email: 'ananya.iyer@college.edu',
        password_hash: passwordHash,
        role: 'teacher',
        department: 'Computer Science & Engineering',
        roll_no: 'FAC-CSE-019',
        email_verified: true,
        account_status: 'active',
        email_verified_at: verifiedAt,
        token_version: 1,
        created_at: new Date(now.getTime() - 25 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextUserId++,
        name: 'Priya Patel',
        email: 'priya.patel@student.edu',
        password_hash: passwordHash,
        role: 'student',
        department: 'CSE (AI/ML)',
        roll_no: '21BCSE104',
        email_verified: true,
        account_status: 'active',
        email_verified_at: verifiedAt,
        token_version: 1,
        created_at: new Date(now.getTime() - 20 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextUserId++,
        name: 'Rahul Verma',
        email: 'rahul.verma@student.edu',
        password_hash: passwordHash,
        role: 'student',
        department: 'CSE (AI/ML)',
        roll_no: '21BCSE142',
        email_verified: true,
        account_status: 'active',
        email_verified_at: verifiedAt,
        token_version: 1,
        created_at: new Date(now.getTime() - 20 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextUserId++,
        name: 'Aarav Mehta',
        email: 'aarav.mehta@student.edu',
        password_hash: passwordHash,
        role: 'student',
        department: 'CSE (Core)',
        roll_no: '21BCSE088',
        email_verified: true,
        account_status: 'active',
        email_verified_at: verifiedAt,
        token_version: 1,
        created_at: new Date(now.getTime() - 18 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextUserId++,
        name: 'Sneha Roy',
        email: 'sneha.roy@student.edu',
        password_hash: passwordHash,
        role: 'student',
        department: 'CSE (Core)',
        roll_no: '21BCSE211',
        email_verified: true,
        account_status: 'active',
        email_verified_at: verifiedAt,
        token_version: 1,
        created_at: new Date(now.getTime() - 15 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextUserId++,
        name: 'Vikram Malhotra',
        email: 'vikram.m@student.edu',
        password_hash: passwordHash,
        role: 'student',
        department: 'Information Tech',
        roll_no: '21BCSE179',
        email_verified: true,
        account_status: 'active',
        email_verified_at: verifiedAt,
        token_version: 1,
        created_at: new Date(now.getTime() - 12 * 24 * 3600000).toISOString(),
      },
    ];

    // 2. Courses
    this.courses = [
      {
        id: this.nextCourseId++,
        code: 'CS402-AI',
        title: 'Artificial Intelligence & Deep Learning',
        department: 'Computer Science & Engineering (AI/ML)',
        semester: 'Semester 6',
        teacher_id: 1,
        created_at: new Date(now.getTime() - 28 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextCourseId++,
        code: 'CS301-DB',
        title: 'Relational Database Management Systems',
        department: 'Computer Science & Engineering',
        semester: 'Semester 6',
        teacher_id: 1,
        created_at: new Date(now.getTime() - 28 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextCourseId++,
        code: 'CS405-DS',
        title: 'Distributed Systems & Consensus',
        department: 'Computer Science & Engineering',
        semester: 'Semester 6',
        teacher_id: 2,
        created_at: new Date(now.getTime() - 24 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextCourseId++,
        code: 'GSS302',
        title: 'Web Development Fundamentals (ClassPulse Practicum)',
        department: 'Computer Science & Engineering',
        semester: 'Semester 3',
        teacher_id: 1,
        created_at: new Date(now.getTime() - 24 * 24 * 3600000).toISOString(),
      },
    ];

    // 3. Enrollments
    const seedEnrollPairs = [
      [1, 3], [1, 4], [1, 5], [1, 6], [1, 7],
      [2, 3], [2, 4], [2, 5], [2, 6], [2, 7],
      [3, 3], [3, 4], [3, 5],
      [4, 3], [4, 4], [4, 5], [4, 6], [4, 7],
    ];
    this.enrollments = seedEnrollPairs.map(([course_id, student_id]) => ({
      id: this.nextEnrollmentId++,
      course_id,
      student_id,
      enrolled_at: new Date(now.getTime() - 14 * 24 * 3600000).toISOString(),
    }));

    // 4. Sessions
    this.sessions = [
      {
        id: this.nextSessionId++,
        title: 'Deep Learning: Transformers, Multi-Head Attention & Positional Encoding',
        course_code: 'CS402-AI',
        teacher_id: 1,
        status: 'active',
        attendance_open: true,
        scheduled_at: now.toISOString(),
        created_at: new Date(now.getTime() - 2 * 3600000).toISOString(),
      },
      {
        id: this.nextSessionId++,
        title: 'Database Systems: B-Tree Indexing & Buffer Pool Architecture',
        course_code: 'CS301-DB',
        teacher_id: 1,
        status: 'completed',
        attendance_open: false,
        scheduled_at: twoDaysAgo,
        created_at: twoDaysAgo,
      },
      {
        id: this.nextSessionId++,
        title: 'Reinforcement Learning: Deep Q-Networks and Policy Gradients',
        course_code: 'CS402-AI',
        teacher_id: 1,
        status: 'scheduled',
        attendance_open: false,
        scheduled_at: tomorrow,
        created_at: new Date().toISOString(),
      },
      {
        id: this.nextSessionId++,
        title: 'Distributed Systems: Raft Consensus & Byzantine Fault Tolerance',
        course_code: 'CS405-DS',
        teacher_id: 2,
        status: 'active',
        attendance_open: true,
        scheduled_at: now.toISOString(),
        created_at: new Date().toISOString(),
      },
    ];

    // 5. Attendance (Priya & Rahul at 100%; Aarav, Sneha, Vikram realistically below 75% at-risk)
    this.attendance = [
      { id: this.nextAttendanceId++, session_id: 1, student_id: 3, status: 'present', marked_at: now.toISOString() },
      { id: this.nextAttendanceId++, session_id: 1, student_id: 4, status: 'present', marked_at: now.toISOString() },
      { id: this.nextAttendanceId++, session_id: 1, student_id: 5, status: 'late', marked_at: now.toISOString() },
      { id: this.nextAttendanceId++, session_id: 1, student_id: 6, status: 'absent', marked_at: now.toISOString() },
      { id: this.nextAttendanceId++, session_id: 2, student_id: 3, status: 'present', marked_at: twoDaysAgo },
      { id: this.nextAttendanceId++, session_id: 2, student_id: 4, status: 'present', marked_at: twoDaysAgo },
      { id: this.nextAttendanceId++, session_id: 2, student_id: 5, status: 'present', marked_at: twoDaysAgo },
      { id: this.nextAttendanceId++, session_id: 2, student_id: 6, status: 'late', marked_at: twoDaysAgo },
      { id: this.nextAttendanceId++, session_id: 2, student_id: 7, status: 'present', marked_at: twoDaysAgo },
      { id: this.nextAttendanceId++, session_id: 4, student_id: 3, status: 'present', marked_at: now.toISOString() },
      { id: this.nextAttendanceId++, session_id: 4, student_id: 4, status: 'present', marked_at: now.toISOString() },
    ];

    // 6. Attendance Audit Logs
    this.attendanceAuditLogs = [
      {
        id: this.nextAuditId++,
        session_id: 1,
        student_id: 5,
        previous_status: 'absent',
        new_status: 'late',
        changed_by: 1,
        reason: 'Verified late arrival during attendance reconciliation',
        changed_at: now.toISOString(),
      },
    ];

    // 7. Polls
    this.polls = [
      {
        id: this.nextPollId++,
        session_id: 1,
        question: 'Which component provides translation invariance in Convolutional Neural Networks?',
        options: [
          'Max Pooling layers',
          'Fully connected dense layers',
          'Batch Normalization layers',
          'Softmax output activation',
        ],
        is_active: true,
        created_by: 1,
        created_at: new Date(now.getTime() - 25 * 60000).toISOString(),
      },
      {
        id: this.nextPollId++,
        session_id: 1,
        question: 'What is the primary computational bottleneck in standard vanilla Self-Attention?',
        options: [
          'O(n^2) time & memory complexity with sequence length n',
          'Matrix inversion of weight parameters',
          'Too many hidden layers in the feedforward network',
          'Gradient explosion in softmax denominator',
        ],
        is_active: true,
        created_by: 1,
        created_at: new Date(now.getTime() - 10 * 60000).toISOString(),
      },
      {
        id: this.nextPollId++,
        session_id: 2,
        question: 'Which index structure provides worst-case O(log N) lookups, insertions, and range scans?',
        options: ['B+ Tree Index', 'Hash Index', 'Inverted Index', 'Bitmap Index'],
        is_active: false,
        created_by: 1,
        created_at: twoDaysAgo,
      },
    ];

    // 8. Poll Responses
    this.pollResponses = [
      { id: this.nextResponseId++, poll_id: 1, student_id: 3, response: 'Max Pooling layers', created_at: now.toISOString() },
      { id: this.nextResponseId++, poll_id: 1, student_id: 4, response: 'Max Pooling layers', created_at: now.toISOString() },
      { id: this.nextResponseId++, poll_id: 1, student_id: 5, response: 'Batch Normalization layers', created_at: now.toISOString() },
      { id: this.nextResponseId++, poll_id: 2, student_id: 3, response: 'O(n^2) time & memory complexity with sequence length n', created_at: now.toISOString() },
      { id: this.nextResponseId++, poll_id: 3, student_id: 3, response: 'B+ Tree Index', created_at: twoDaysAgo },
      { id: this.nextResponseId++, poll_id: 3, student_id: 4, response: 'B+ Tree Index', created_at: twoDaysAgo },
      { id: this.nextResponseId++, poll_id: 3, student_id: 5, response: 'Hash Index', created_at: twoDaysAgo },
    ];

    // 9. Doubts
    this.doubts = [
      {
        id: this.nextDoubtId++,
        session_id: 1,
        student_id: 3,
        question: 'Why do we specifically use sinusoids of different frequencies for positional encoding in Transformer architectures?',
        is_resolved: true,
        answer: 'Sinusoids allow the model to easily learn relative positions because for any fixed offset k, PE(pos+k) can be represented as a linear function of PE(pos).',
        resolved_at: now.toISOString(),
        created_at: new Date(now.getTime() - 40 * 60000).toISOString(),
      },
      {
        id: this.nextDoubtId++,
        session_id: 1,
        student_id: 4,
        question: 'In Scaled Dot-Product Attention, what happens if we do not divide Q*K^T by sqrt(d_k)?',
        is_resolved: false,
        answer: null,
        resolved_at: null,
        created_at: new Date(now.getTime() - 15 * 60000).toISOString(),
      },
      {
        id: this.nextDoubtId++,
        session_id: 2,
        student_id: 5,
        question: 'How does the B+ Tree differ from a standard B-Tree in terms of range scan efficiency?',
        is_resolved: true,
        answer: 'In B+ Trees, all data records are stored in the leaf nodes, which are linked together in a doubly linked list. Range scans only require traversing leaves rather than traversing tree branches.',
        resolved_at: twoDaysAgo,
        created_at: twoDaysAgo,
      },
    ];

    // 10. Quizzes
    const q1 = {
      id: this.nextQuestionId++,
      quiz_id: 1,
      question: 'What is the role of the Value matrix (V) in Self-Attention?',
      options: [
        'It represents the actual content/information to be weighted and aggregated',
        'It specifies the query target that determines relevance',
        'It normalizes the key representations',
        'It prevents vanishing gradients across time steps',
      ],
      correct_option: 0,
      points: 10,
    };

    const q2 = {
      id: this.nextQuestionId++,
      quiz_id: 1,
      question: 'Which mechanism enables Multi-Head Attention to attend to information at different representation subspaces?',
      options: [
        'Projecting Q, K, and V multiple times with independent learned linear projections',
        'Stacking recurrent LSTM cells in parallel',
        'Using separate dropout masks for each layer',
        'Applying different activation functions per head',
      ],
      correct_option: 0,
      points: 10,
    };

    this.quizzes = [
      {
        id: this.nextQuizId++,
        session_id: 1,
        title: 'Transformers & Attention Mechanisms Quick Check',
        description: 'Verify your understanding of Query, Key, Value vectors and multi-head attention.',
        time_limit_minutes: 10,
        is_active: true,
        created_by: 1,
        created_at: now.toISOString(),
        questions: [q1, q2],
      },
    ];

    this.quizSubmissions = [
      {
        id: this.nextSubmissionId++,
        quiz_id: 1,
        student_id: 3,
        score: 20,
        total_points: 20,
        answers: { [q1.id]: 0, [q2.id]: 0 },
        submitted_at: now.toISOString(),
      },
    ];

    // 11. GSS302 Syllabus Mappings (Preserves exact 3 project modules)
    this.syllabusMappings = [
      {
        id: this.nextSyllabusId++,
        course_code: 'GSS302',
        module_number: 1,
        module_title: 'Semantic Document Architecture',
        unit_name: 'Module 1 · Structure & Accessibility',
        topic: 'Accessible HTML5 landmarks, tabular rosters, and validated academic forms',
        session_id: 2,
        learning_outcome: 'Build accessible multi-page academic portals using semantic HTML5 elements and ARIA labels.',
        student_activity: 'Complete student enrollment form, update profile, and review chronological attendance logs.',
        module_route: '/attendance.html',
        is_completed: true,
        updated_at: twoDaysAgo,
        created_at: twoDaysAgo,
      },
      {
        id: this.nextSyllabusId++,
        course_code: 'GSS302',
        module_number: 2,
        module_title: 'Responsive Layouts & Visual Hierarchy',
        unit_name: 'Module 2 · Adaptive Interface Systems',
        topic: 'CSS3 Grid, Flexbox, responsive breakpoints, and tabular data alignment',
        session_id: 1,
        learning_outcome: 'Design adaptive desktop, tablet, and mobile interfaces with consistent visual hierarchy.',
        student_activity: 'Navigate responsive Faculty and Student portals across lecture hall and mobile viewports.',
        module_route: '/student-dashboard.html',
        is_completed: true,
        updated_at: now.toISOString(),
        created_at: twoDaysAgo,
      },
      {
        id: this.nextSyllabusId++,
        course_code: 'GSS302',
        module_number: 3,
        module_title: 'Dynamic Engagement & Data Insights',
        unit_name: 'Module 3 · Interactive Workflows',
        topic: 'REST APIs, Socket.IO real-time polls, Q&A moderation, and 75% analytics',
        session_id: 1,
        learning_outcome: 'Integrate authenticated REST & Socket.IO workflows for live polls, academic Q&A, and database-driven analytics.',
        student_activity: 'Vote in active lecture polls, submit academic doubts, and track 75% attendance eligibility.',
        module_route: '/polls.html',
        is_completed: false,
        updated_at: now.toISOString(),
        created_at: twoDaysAgo,
      },
    ];
  }

  getTableStats() {
    return {
      users: this.users.length,
      courses: this.courses.length,
      enrollments: this.enrollments.length,
      sessions: this.sessions.length,
      attendance: this.attendance.length,
      attendance_audit_logs: this.attendanceAuditLogs.length,
      polls: this.polls.length,
      poll_responses: this.pollResponses.length,
      doubts: this.doubts.length,
      quizzes: this.quizzes.length,
      quiz_submissions: this.quizSubmissions.length,
      syllabus_mappings: this.syllabusMappings.length,
      email_verification_otps: this.emailVerificationOtps.length,
      faculty_invitations: this.facultyInvitations.length,
    };
  }

  findUserByEmail(email) {
    return this.users.find((u) => u.email.toLowerCase() === String(email || '').toLowerCase());
  }

  findUserById(id) {
    return this.users.find((u) => u.id === id);
  }

  getAllStudents() {
    return this.users.filter((u) => u.role === 'student');
  }

  getAllTeachers() {
    return this.users.filter((u) => u.role === 'teacher');
  }

  enrollStudentInDefaultCourses(studentId) {
    const defaultCodes = new Set(['CS402-AI', 'CS301-DB', 'GSS302']);
    this.courses
      .filter((c) => defaultCodes.has(c.code))
      .forEach((c) => {
        const exists = this.enrollments.some((e) => e.course_id === c.id && e.student_id === studentId);
        if (!exists) {
          this.enrollments.push({
            id: this.nextEnrollmentId++,
            course_id: c.id,
            student_id: studentId,
            enrolled_at: new Date().toISOString(),
          });
        }
      });
  }

  createUser(userData) {
    const existing = this.findUserByEmail(userData.email);
    if (existing) {
      throw new Error(`User with email '${userData.email}' already exists.`);
    }
    const isVerified = Boolean(userData.email_verified);
    const status = userData.account_status || (isVerified ? 'active' : 'pending_verification');
    const newUser = {
      id: this.nextUserId++,
      name: userData.name,
      email: userData.email.toLowerCase(),
      password_hash: userData.password_hash,
      role: userData.role,
      department: userData.department || 'Computer Science & Engineering',
      roll_no: userData.roll_no || null,
      email_verified: isVerified,
      account_status: status,
      email_verified_at: isVerified ? new Date().toISOString() : null,
      token_version: 1,
      created_at: new Date().toISOString(),
    };
    this.users.push(newUser);

    if (newUser.role === 'student' && isVerified && status === 'active') {
      this.enrollStudentInDefaultCourses(newUser.id);
    }
    return newUser;
  }

  createPendingStudentWithOtp({ name, email, password_hash, roll_no, department, otp_hash, expires_at }) {
    const user = this.createUser({
      name,
      email,
      password_hash,
      role: 'student',
      roll_no,
      department,
      email_verified: false,
      account_status: 'pending_verification',
    });
    const otpRecord = this.issueOtpForUser(user.id, 'email_verification', otp_hash, expires_at);
    return { user, otpRecord };
  }

  deleteUserById(userId) {
    const idx = this.users.findIndex((u) => u.id === userId);
    if (idx === -1) return false;
    this.users.splice(idx, 1);
    this.emailVerificationOtps = this.emailVerificationOtps.filter((o) => o.user_id !== userId);
    this.enrollments = this.enrollments.filter((e) => e.student_id !== userId);
    return true;
  }

  checkOtpSendRateLimit(userId, purpose, cooldownMs, maxSendsPer15Min) {
    const now = Date.now();
    const fifteenMinAgo = now - 15 * 60 * 1000;
    const recent = this.emailVerificationOtps
      .filter((o) => o.user_id === userId && o.purpose === purpose)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    if (recent.length > 0) {
      const elapsedMs = now - new Date(recent[0].created_at).getTime();
      if (elapsedMs < cooldownMs) {
        const retryAfterSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
        return { allowed: false, reason: 'cooldown', retryAfterSeconds };
      }
    }

    const sendsInWindow = recent.filter((o) => new Date(o.created_at).getTime() >= fifteenMinAgo).length;
    if (sendsInWindow >= maxSendsPer15Min) {
      return { allowed: false, reason: 'quota', retryAfterSeconds: 900 };
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }

  issueOtpForUser(userId, purpose, otp_hash, expires_at) {
    const nowIso = new Date().toISOString();
    // Invalidate all previous unconsumed OTPs for this user and purpose
    this.emailVerificationOtps.forEach((o) => {
      if (o.user_id === userId && o.purpose === purpose && !o.consumed_at) {
        o.consumed_at = nowIso;
      }
    });

    const record = {
      id: this.nextOtpId++,
      user_id: userId,
      purpose,
      otp_hash,
      expires_at: expires_at instanceof Date ? expires_at.toISOString() : expires_at,
      attempts: 0,
      consumed_at: null,
      created_at: nowIso,
    };
    this.emailVerificationOtps.push(record);
    return record;
  }

  getLatestActiveOtp(userId, purpose) {
    const matches = this.emailVerificationOtps
      .filter((o) => o.user_id === userId && o.purpose === purpose && !o.consumed_at)
      .sort((a, b) => b.id - a.id);
    return matches[0] || null;
  }

  getLatestOtpAny(userId, purpose) {
    const matches = this.emailVerificationOtps
      .filter((o) => o.user_id === userId && o.purpose === purpose)
      .sort((a, b) => b.id - a.id);
    return matches[0] || null;
  }

  incrementOtpAttempts(otpId, shouldInvalidate = false) {
    const rec = this.emailVerificationOtps.find((o) => o.id === otpId);
    if (!rec) return null;
    rec.attempts += 1;
    if (shouldInvalidate) {
      rec.consumed_at = new Date().toISOString();
    }
    return rec;
  }

  consumeOtpAndVerifyEmail(otpId, userId) {
    const nowIso = new Date().toISOString();
    const rec = this.emailVerificationOtps.find((o) => o.id === otpId && o.user_id === userId && !o.consumed_at);
    if (!rec) return null;
    rec.consumed_at = nowIso;

    const user = this.findUserById(userId);
    if (!user) return null;
    user.email_verified = true;
    user.account_status = 'active';
    user.email_verified_at = nowIso;

    if (user.role === 'student') {
      this.enrollStudentInDefaultCourses(user.id);
    }
    return user;
  }

  consumeOtpAndResetPassword(otpId, userId, newPasswordHash) {
    const nowIso = new Date().toISOString();
    const rec = this.emailVerificationOtps.find((o) => o.id === otpId && o.user_id === userId && !o.consumed_at);
    if (!rec) return null;
    rec.consumed_at = nowIso;

    const user = this.findUserById(userId);
    if (!user) return null;
    user.password_hash = newPasswordHash;
    user.token_version = (user.token_version || 1) + 1;
    return user;
  }

  setUserAccountStatus(userId, { account_status, email_verified }) {
    const user = this.findUserById(userId);
    if (!user) return null;
    if (typeof email_verified === 'boolean') {
      user.email_verified = email_verified;
      if (email_verified && !user.email_verified_at) {
        user.email_verified_at = new Date().toISOString();
      }
    }
    if (account_status) {
      user.account_status = account_status;
      if (account_status === 'disabled') {
        user.token_version = (user.token_version || 1) + 1;
      }
      if (account_status === 'active' && user.role === 'student') {
        this.enrollStudentInDefaultCourses(user.id);
      }
    }
    return user;
  }

  createFacultyInvitation({ email, name, department, roll_no, token_hash, invited_by, expires_at }) {
    const nowIso = new Date().toISOString();
    const normalizedEmail = email.toLowerCase();
    // Invalidate any previous unconsumed invitations for the same email
    this.facultyInvitations.forEach((inv) => {
      if (inv.email.toLowerCase() === normalizedEmail && !inv.consumed_at) {
        inv.consumed_at = nowIso;
      }
    });

    const invite = {
      id: this.nextInviteId++,
      email: normalizedEmail,
      name,
      department: department || 'Computer Science & Engineering',
      roll_no: roll_no || null,
      token_hash,
      invited_by,
      expires_at: expires_at instanceof Date ? expires_at.toISOString() : expires_at,
      consumed_at: null,
      created_at: nowIso,
    };
    this.facultyInvitations.push(invite);
    return invite;
  }

  getFacultyInvitationByHash(tokenHash) {
    return this.facultyInvitations.find((inv) => inv.token_hash === tokenHash) || null;
  }

  acceptFacultyInvitation({ token_hash, password_hash }) {
    const invite = this.getFacultyInvitationByHash(token_hash);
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

    const existing = this.findUserByEmail(invite.email);
    if (existing) {
      const err = new Error('An account with this email already exists.');
      err.status = 409;
      throw err;
    }

    invite.consumed_at = new Date().toISOString();
    const newFaculty = this.createUser({
      name: invite.name,
      email: invite.email,
      password_hash,
      role: 'teacher',
      department: invite.department,
      roll_no: invite.roll_no,
      email_verified: true,
      account_status: 'active',
    });
    return newFaculty;
  }

  updateUserProfile(userId, data) {
    const user = this.findUserById(userId);
    if (!user) throw new Error('User not found');
    if (data.name) user.name = data.name.trim();
    if (data.department) user.department = data.department.trim();
    if (data.roll_no !== undefined) user.roll_no = data.roll_no ? data.roll_no.trim() : null;
    return user;
  }

  // --- COURSES & ENROLLMENTS ---
  getAllCourses(currentUserId = null) {
    return this.courses.map((c) => {
      const teacher = this.findUserById(c.teacher_id);
      const enrolledCount = this.enrollments.filter((e) => e.course_id === c.id).length;
      const sessionsCount = this.sessions.filter((s) => s.course_code === c.code).length;
      const isEnrolled = currentUserId
        ? this.enrollments.some((e) => e.course_id === c.id && e.student_id === currentUserId)
        : false;
      return {
        ...c,
        teacher_name: teacher ? teacher.name : 'Department Faculty',
        enrolled_count: enrolledCount,
        sessions_count: sessionsCount,
        is_enrolled: isEnrolled,
      };
    });
  }

  createCourse({ code, title, department, semester, teacher_id }) {
    const upperCode = code.trim().toUpperCase();
    if (this.courses.some((c) => c.code.toUpperCase() === upperCode)) {
      throw new Error(`Course with code '${upperCode}' already exists.`);
    }
    const course = {
      id: this.nextCourseId++,
      code: upperCode,
      title: title.trim(),
      department: (department && department.trim()) || 'Computer Science & Engineering',
      semester: (semester && semester.trim()) || 'Semester 6',
      teacher_id,
      created_at: new Date().toISOString(),
    };
    this.courses.push(course);
    return {
      ...course,
      teacher_name: this.findUserById(teacher_id)?.name || 'Department Faculty',
      enrolled_count: 0,
      sessions_count: 0,
      is_enrolled: false,
    };
  }

  getCourseById(courseId) {
    return this.courses.find((c) => c.id === courseId) || null;
  }

  updateCourse(courseId, { title, department, semester }) {
    const course = this.courses.find((c) => c.id === courseId);
    if (!course) return null;
    if (title && title.trim()) course.title = title.trim();
    if (department && department.trim()) course.department = department.trim();
    if (semester && semester.trim()) course.semester = semester.trim();
    return this.getAllCourses(null).find((c) => c.id === courseId) || course;
  }

  getCourseStudents(courseId) {
    const course = this.courses.find((c) => c.id === courseId);
    if (!course) return null;
    const enrollments = this.enrollments.filter((e) => e.course_id === courseId);
    return enrollments
      .map((e) => {
        const st = this.findUserById(e.student_id);
        if (!st) return null;
        const stats = this.getStudentAttendanceStats(st.id);
        return {
          id: st.id,
          name: st.name,
          email: st.email,
          roll_no: st.roll_no || null,
          department: st.department || 'CSE',
          enrolled_at: e.enrolled_at,
          attendancePercentage: stats.percentage,
          isAtRisk: stats.percentage < 75,
        };
      })
      .filter(Boolean);
  }

  enrollStudentInCourse(courseId, studentId) {
    const course = this.courses.find((c) => c.id === courseId);
    if (!course) throw new Error('Course not found');
    const existing = this.enrollments.find((e) => e.course_id === courseId && e.student_id === studentId);
    if (existing) {
      return { alreadyEnrolled: true, enrollment: existing, course };
    }
    const enrollment = {
      id: this.nextEnrollmentId++,
      course_id: courseId,
      student_id: studentId,
      enrolled_at: new Date().toISOString(),
    };
    this.enrollments.push(enrollment);
    return { alreadyEnrolled: false, enrollment, course };
  }

  getEnrolledCourseCodes(studentId) {
    const courseIds = new Set(this.enrollments.filter((e) => e.student_id === studentId).map((e) => e.course_id));
    return new Set(this.courses.filter((c) => courseIds.has(c.id)).map((c) => c.code.toUpperCase()));
  }

  isStudentEnrolledInCourseCode(studentId, courseCode) {
    const course = this.courses.find((c) => c.code.toUpperCase() === String(courseCode || '').toUpperCase());
    if (!course) return true; // If course not registered in catalog, allow session access
    return this.enrollments.some((e) => e.course_id === course.id && e.student_id === studentId);
  }

  // --- SESSIONS ---
  getAllSessions(currentUser = null) {
    let list = this.sessions;
    if (currentUser && currentUser.role === 'student') {
      const enrolledCodes = this.getEnrolledCourseCodes(currentUser.id);
      if (enrolledCodes.size > 0) {
        list = this.sessions.filter(
          (s) => enrolledCodes.has(s.course_code.toUpperCase()) || !this.courses.some((c) => c.code.toUpperCase() === s.course_code.toUpperCase())
        );
      }
    }

    return list.map((s) => {
      const teacher = this.findUserById(s.teacher_id);
      const presentCount = this.attendance.filter(
        (a) => a.session_id === s.id && (a.status === 'present' || a.status === 'late')
      ).length;
      const doubtsCount = this.doubts.filter((d) => d.session_id === s.id).length;
      const pollsCount = this.polls.filter((p) => p.session_id === s.id).length;
      const studentAtt =
        currentUser && currentUser.role === 'student'
          ? this.attendance.find((a) => a.session_id === s.id && a.student_id === currentUser.id)
          : null;

      return {
        ...s,
        attendance_open: Boolean(s.attendance_open),
        teacher_name: teacher ? teacher.name : 'Unknown Faculty',
        present_count: presentCount,
        doubts_count: doubtsCount,
        polls_count: pollsCount,
        my_attendance_status: studentAtt ? studentAtt.status : null,
      };
    });
  }

  getSessionById(id) {
    const s = this.sessions.find((session) => session.id === id);
    if (!s) return null;
    const teacher = this.findUserById(s.teacher_id);
    return {
      ...s,
      attendance_open: Boolean(s.attendance_open),
      teacher_name: teacher ? teacher.name : 'Unknown Faculty',
    };
  }

  createSession(data) {
    const newSession = {
      id: this.nextSessionId++,
      title: data.title,
      course_code: data.course_code.toUpperCase(),
      teacher_id: data.teacher_id,
      status: 'scheduled',
      attendance_open: false,
      scheduled_at: data.scheduled_at,
      created_at: new Date().toISOString(),
    };
    this.sessions.unshift(newSession);
    return this.getSessionById(newSession.id);
  }

  updateSession(id, { title, course_code, scheduled_at }) {
    const s = this.sessions.find((sess) => sess.id === id);
    if (!s) return null;
    if (title && title.trim()) s.title = title.trim();
    if (course_code && course_code.trim()) s.course_code = course_code.trim().toUpperCase();
    if (scheduled_at) s.scheduled_at = scheduled_at;
    return this.getSessionById(id);
  }

  updateSessionStatus(id, status) {
    const s = this.sessions.find((sess) => sess.id === id);
    if (!s) return null;
    s.status = status;
    if (status === 'active') s.attendance_open = true;
    if (status === 'completed' || status === 'cancelled') s.attendance_open = false;
    return this.getSessionById(id);
  }

  setAttendanceWindow(id, isOpen) {
    const s = this.sessions.find((sess) => sess.id === id);
    if (!s) return null;
    s.attendance_open = Boolean(isOpen);
    if (isOpen && s.status === 'scheduled') {
      s.status = 'active';
    }
    return this.getSessionById(id);
  }

  // --- ATTENDANCE & AUDIT ---
  getSessionAttendance(sessionId) {
    const allStudents = this.getAllStudents();
    const records = this.attendance.filter((a) => a.session_id === sessionId);

    return allStudents.map((student) => {
      const rec = records.find((a) => a.student_id === student.id);
      return {
        student_id: student.id,
        name: student.name,
        email: student.email,
        roll_no: student.roll_no || null,
        department: student.department || 'CSE',
        status: rec ? rec.status : 'unmarked',
        marked_at: rec ? rec.marked_at : null,
      };
    });
  }

  markAttendance(sessionId, studentId, status, changedBy = null, reason = null) {
    const session = this.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Session not found');

    const student = this.findUserById(studentId);
    if (!student || student.role !== 'student') throw new Error('Valid student ID required');

    let rec = this.attendance.find((a) => a.session_id === sessionId && a.student_id === studentId);
    if (rec) {
      const prevStatus = rec.status;
      rec.status = status;
      rec.marked_at = new Date().toISOString();
      if (prevStatus !== status && changedBy) {
        this.attendanceAuditLogs.unshift({
          id: this.nextAuditId++,
          session_id: sessionId,
          student_id: studentId,
          previous_status: prevStatus,
          new_status: status,
          changed_by: changedBy,
          reason: reason || 'Faculty attendance update',
          changed_at: new Date().toISOString(),
        });
      }
      return rec;
    }

    const newRec = {
      id: this.nextAttendanceId++,
      session_id: sessionId,
      student_id: studentId,
      status,
      marked_at: new Date().toISOString(),
    };
    this.attendance.push(newRec);
    return newRec;
  }

  checkInAttendance(sessionId, studentId) {
    const session = this.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Session not found');
    if (session.status !== 'active' || !session.attendance_open) {
      const err = new Error('Attendance check-in is not currently open for this session.');
      err.status = 400;
      throw err;
    }
    if (!this.isStudentEnrolledInCourseCode(studentId, session.course_code)) {
      const err = new Error('You are not enrolled in this course.');
      err.status = 403;
      throw err;
    }
    const existing = this.attendance.find((a) => a.session_id === sessionId && a.student_id === studentId);
    if (existing) {
      const err = new Error(`Attendance already recorded as '${existing.status}' for this session.`);
      err.status = 409;
      throw err;
    }
    const newRec = {
      id: this.nextAttendanceId++,
      session_id: sessionId,
      student_id: studentId,
      status: 'present',
      marked_at: new Date().toISOString(),
    };
    this.attendance.push(newRec);
    return newRec;
  }

  getAttendanceAuditLogs(sessionId) {
    return this.attendanceAuditLogs
      .filter((log) => log.session_id === sessionId)
      .map((log) => {
        const student = this.findUserById(log.student_id);
        const faculty = this.findUserById(log.changed_by);
        return {
          ...log,
          student_name: student ? student.name : 'Student',
          student_roll_no: student ? student.roll_no : null,
          changed_by_name: faculty ? faculty.name : 'Faculty',
        };
      });
  }

  getStudentAttendanceStats(studentId) {
    const enrolledCodes = this.getEnrolledCourseCodes(studentId);
    const eligibleSessions = this.sessions.filter((s) => {
      if (s.status !== 'completed' && s.status !== 'active') return false;
      if (enrolledCodes.size === 0) return true;
      return (
        enrolledCodes.has(s.course_code.toUpperCase()) ||
        !this.courses.some((c) => c.code.toUpperCase() === s.course_code.toUpperCase())
      );
    });
    const eligibleIds = new Set(eligibleSessions.map((s) => s.id));
    const totalSessions = eligibleSessions.length;

    const studentRecords = this.attendance.filter((a) => a.student_id === studentId);
    const eligibleRecords = studentRecords.filter((a) => eligibleIds.has(a.session_id));

    const presentCount = eligibleRecords.filter((a) => a.status === 'present').length;
    const lateCount = eligibleRecords.filter((a) => a.status === 'late').length;
    const absentCount = eligibleRecords.filter((a) => a.status === 'absent').length;

    const effectivePresent = presentCount + lateCount * 0.8;
    const percentage = totalSessions > 0 ? Math.min(100, Math.round((effectivePresent / totalSessions) * 100)) : 100;

    const sessionHistory = studentRecords
      .map((r) => {
        const session = this.sessions.find((s) => s.id === r.session_id);
        return {
          session_id: r.session_id,
          title: session ? session.title : 'Session',
          course_code: session ? session.course_code : '',
          date: session ? session.scheduled_at : r.marked_at,
          status: r.status,
          marked_at: r.marked_at,
        };
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date));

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

  // --- POLLS ---
  getPollById(pollId) {
    return this.polls.find((p) => p.id === pollId) || null;
  }

  getSessionPolls(sessionId, currentUserId) {
    const polls = this.polls.filter((p) => p.session_id === sessionId);
    return polls.map((poll) => {
      const responses = this.pollResponses.filter((r) => r.poll_id === poll.id);
      const totalResponses = responses.length;

      const optionCounts = {};
      poll.options.forEach((opt) => {
        optionCounts[opt] = 0;
      });
      responses.forEach((r) => {
        optionCounts[r.response] = (optionCounts[r.response] || 0) + 1;
      });

      const optionsWithBreakdown = poll.options.map((opt) => {
        const count = optionCounts[opt] || 0;
        const percent = totalResponses > 0 ? Math.round((count / totalResponses) * 100) : 0;
        return { option: opt, votes: count, percentage: percent };
      });

      const userResponse = currentUserId ? responses.find((r) => r.student_id === currentUserId) : null;

      return {
        id: poll.id,
        session_id: poll.session_id,
        question: poll.question,
        options: poll.options,
        is_active: poll.is_active,
        created_at: poll.created_at,
        total_votes: totalResponses,
        breakdown: optionsWithBreakdown,
        has_voted: !!userResponse,
        user_choice: userResponse ? userResponse.response : null,
      };
    });
  }

  createPoll(data) {
    const session = this.sessions.find((s) => s.id === data.session_id);
    if (!session) throw new Error('Session not found');
    const newPoll = {
      id: this.nextPollId++,
      session_id: data.session_id,
      question: data.question,
      options: data.options,
      is_active: true,
      created_by: data.created_by,
      created_at: new Date().toISOString(),
    };
    this.polls.unshift(newPoll);
    return newPoll;
  }

  recordPollResponse(pollId, studentId, response) {
    const poll = this.polls.find((p) => p.id === pollId);
    if (!poll) throw new Error('Poll not found');
    if (!poll.is_active) throw new Error('This poll is closed');
    if (!poll.options.includes(response)) throw new Error('Invalid option selected');

    const existing = this.pollResponses.find((r) => r.poll_id === pollId && r.student_id === studentId);
    if (existing) {
      throw new Error('You have already submitted a response for this poll');
    }

    const newResponse = {
      id: this.nextResponseId++,
      poll_id: pollId,
      student_id: studentId,
      response,
      created_at: new Date().toISOString(),
    };
    this.pollResponses.push(newResponse);
    return { ...newResponse, session_id: poll.session_id };
  }

  setPollStatus(pollId, isActive) {
    const poll = this.polls.find((p) => p.id === pollId);
    if (!poll) return null;
    poll.is_active = Boolean(isActive);
    return poll;
  }

  deletePoll(pollId) {
    const idx = this.polls.findIndex((p) => p.id === pollId);
    if (idx === -1) return null;
    const [removed] = this.polls.splice(idx, 1);
    this.pollResponses = this.pollResponses.filter((r) => r.poll_id !== pollId);
    return removed;
  }

  // --- DOUBTS ---
  getSessionDoubts(sessionId) {
    const sessionDoubts = this.doubts.filter((d) => d.session_id === sessionId);
    return sessionDoubts
      .map((d) => {
        const student = this.findUserById(d.student_id);
        return {
          ...d,
          student_name: student ? student.name : 'Student',
        };
      })
      .sort((a, b) => Number(a.is_resolved) - Number(b.is_resolved) || new Date(b.created_at) - new Date(a.created_at));
  }

  createDoubt(sessionId, studentId, question) {
    const session = this.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Session not found');
    const newDoubt = {
      id: this.nextDoubtId++,
      session_id: sessionId,
      student_id: studentId,
      question,
      is_resolved: false,
      answer: null,
      resolved_at: null,
      created_at: new Date().toISOString(),
    };
    this.doubts.unshift(newDoubt);
    return newDoubt;
  }

  resolveDoubt(doubtId, answer) {
    const doubt = this.doubts.find((d) => d.id === doubtId);
    if (!doubt) throw new Error('Doubt not found');
    doubt.is_resolved = true;
    if (answer) doubt.answer = answer;
    doubt.resolved_at = new Date().toISOString();
    return doubt;
  }

  // --- QUIZZES ---
  getQuizById(quizId) {
    return this.quizzes.find((q) => q.id === quizId) || null;
  }

  getSessionQuizzes(sessionId, currentUser) {
    const studentId = typeof currentUser === 'object' && currentUser ? currentUser.id : currentUser;
    const isTeacher = typeof currentUser === 'object' && currentUser?.role === 'teacher';
    const quizzes = this.quizzes.filter((q) => q.session_id === sessionId);
    return quizzes.map((q) => {
      const allSubs = this.quizSubmissions.filter((s) => s.quiz_id === q.id);
      const submission =
        !isTeacher && studentId
          ? allSubs.find((s) => s.student_id === studentId)
          : null;
      const totalPoints = q.questions.reduce((sum, item) => sum + Number(item.points || 0), 0);
      const avgPercent =
        allSubs.length > 0 && totalPoints > 0
          ? Math.round(
              (allSubs.reduce((sum, s) => sum + Number(s.score || 0), 0) / (allSubs.length * totalPoints)) * 100
            )
          : 0;

      const sanitizedQuestions = q.questions.map((ques) => ({
        id: ques.id,
        question: ques.question,
        options: ques.options,
        points: ques.points,
        // Never leak correct_option to students before submission
        correct_option: isTeacher || submission ? ques.correct_option : undefined,
      }));

      return {
        id: q.id,
        session_id: q.session_id,
        title: q.title,
        description: q.description,
        time_limit_minutes: q.time_limit_minutes,
        is_active: Boolean(q.is_active),
        created_at: q.created_at,
        question_count: q.questions.length,
        total_points: totalPoints,
        attempts_count: allSubs.length,
        average_score_percent: avgPercent,
        questions: sanitizedQuestions,
        submission: submission
          ? {
              score: submission.score,
              total_points: submission.total_points,
              percentage:
                submission.total_points > 0
                  ? Math.round((submission.score / submission.total_points) * 100)
                  : 0,
              submitted_at: submission.submitted_at,
              answers: submission.answers,
            }
          : null,
      };
    });
  }

  createQuiz(data) {
    const session = this.sessions.find((s) => s.id === data.session_id);
    if (!session) throw new Error('Session not found');
    const quizId = this.nextQuizId++;
    const questionsWithIds = data.questions.map((q) => ({
      id: this.nextQuestionId++,
      quiz_id: quizId,
      question: q.question.trim(),
      options: q.options.map((o) => String(o).trim()),
      correct_option: Number(q.correct_option),
      points: Number(q.points) || 10,
    }));

    const newQuiz = {
      id: quizId,
      session_id: data.session_id,
      title: data.title,
      description: data.description || '',
      time_limit_minutes: data.time_limit_minutes || 10,
      is_active: true,
      created_by: data.created_by,
      created_at: new Date().toISOString(),
      questions: questionsWithIds,
    };

    this.quizzes.unshift(newQuiz);
    return newQuiz;
  }

  setQuizStatus(quizId, isActive) {
    const quiz = this.quizzes.find((q) => q.id === quizId);
    if (!quiz) return null;
    quiz.is_active = Boolean(isActive);
    return quiz;
  }

  deleteQuiz(quizId) {
    const idx = this.quizzes.findIndex((q) => q.id === quizId);
    if (idx === -1) return null;
    const [removed] = this.quizzes.splice(idx, 1);
    this.quizSubmissions = this.quizSubmissions.filter((s) => s.quiz_id !== quizId);
    return removed;
  }

  getQuizResults(quizId) {
    const quiz = this.quizzes.find((q) => q.id === quizId);
    if (!quiz) return null;
    const totalPoints = quiz.questions.reduce((sum, q) => sum + Number(q.points || 0), 0);
    const results = this.quizSubmissions
      .filter((s) => s.quiz_id === quizId)
      .map((s) => {
        const student = this.findUserById(s.student_id);
        return {
          id: s.id,
          student_id: s.student_id,
          student_name: student ? student.name : 'Student',
          student_email: student ? student.email : '',
          student_roll_no: student ? student.roll_no : null,
          score: s.score,
          total_points: s.total_points,
          percentage: s.total_points > 0 ? Math.round((s.score / s.total_points) * 100) : 0,
          submitted_at: s.submitted_at,
        };
      })
      .sort((a, b) => b.score - a.score || new Date(a.submitted_at) - new Date(b.submitted_at));

    const avgPercent =
      results.length > 0
        ? Math.round(results.reduce((sum, r) => sum + r.percentage, 0) / results.length)
        : 0;

    return {
      quiz: {
        id: quiz.id,
        session_id: quiz.session_id,
        title: quiz.title,
        is_active: Boolean(quiz.is_active),
        total_points: totalPoints,
        question_count: quiz.questions.length,
      },
      attemptsCount: results.length,
      averageScorePercent: avgPercent,
      results,
    };
  }

  submitQuizAnswers(quizId, studentId, answers) {
    const quiz = this.quizzes.find((q) => q.id === quizId);
    if (!quiz) {
      const err = new Error('Quiz not found');
      err.status = 404;
      throw err;
    }
    if (!quiz.is_active) {
      const err = new Error('This quiz is closed and no longer accepting submissions.');
      err.status = 400;
      throw err;
    }

    const session = this.sessions.find((s) => s.id === quiz.session_id);
    if (session && !this.isStudentEnrolledInCourseCode(studentId, session.course_code)) {
      const err = new Error('You are not enrolled in this course to attempt this quiz.');
      err.status = 403;
      throw err;
    }

    const existing = this.quizSubmissions.find((s) => s.quiz_id === quizId && s.student_id === studentId);
    if (existing) {
      const err = new Error('You have already submitted this quiz.');
      err.status = 409;
      throw err;
    }

    let totalScore = 0;
    let totalPoints = 0;
    const questionFeedback = [];

    quiz.questions.forEach((q) => {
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
    });

    const submission = {
      id: this.nextSubmissionId++,
      quiz_id: quizId,
      session_id: quiz.session_id,
      student_id: studentId,
      score: totalScore,
      total_points: totalPoints,
      percentage: totalPoints > 0 ? Math.round((totalScore / totalPoints) * 100) : 0,
      answers,
      feedback: questionFeedback,
      submitted_at: new Date().toISOString(),
    };
    this.quizSubmissions.push(submission);
    return submission;
  }

  // --- GSS302 SYLLABUS MAPPING ---
  getSyllabusMappings() {
    const items = this.syllabusMappings
      .map((item) => {
        const sess = item.session_id ? this.sessions.find((s) => s.id === item.session_id) : null;
        return {
          ...item,
          is_completed: Boolean(item.is_completed),
          session_title: sess ? sess.title : null,
          session_status: sess ? sess.status : null,
        };
      })
      .sort((a, b) => a.module_number - b.module_number);

    const completedCount = items.filter((i) => i.is_completed).length;
    const progressPercent = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;
    return { items, totalCount: items.length, completedCount, progressPercent };
  }

  toggleSyllabusTopic(id, isCompleted) {
    const item = this.syllabusMappings.find((m) => m.id === id);
    if (!item) return null;
    item.is_completed = Boolean(isCompleted);
    item.updated_at = new Date().toISOString();
    return item;
  }

  // --- STUDENT ROSTER (FACULTY) ---
  getStudentRoster() {
    return this.getAllStudents().map((student) => {
      const stats = this.getStudentAttendanceStats(student.id);
      const enrolledCourses = this.enrollments.filter((e) => e.student_id === student.id).length;
      const pollVotes = this.pollResponses.filter((r) => r.student_id === student.id).length;
      const doubtsAsked = this.doubts.filter((d) => d.student_id === student.id).length;
      return {
        id: student.id,
        name: student.name,
        email: student.email,
        roll_no: student.roll_no || null,
        department: student.department || 'CSE',
        enrolledCourses,
        attendancePercentage: stats.percentage,
        isAtRisk: stats.percentage < 75,
        attended: stats.presentCount,
        late: stats.lateCount,
        totalSessions: stats.totalSessions,
        pollVotes,
        doubtsAsked,
      };
    });
  }

  // --- ANALYTICS (FACULTY OVERVIEW & STUDENT INSIGHTS) ---
  getAnalyticsOverview() {
    const students = this.getAllStudents();
    const totalAttendanceMarks = this.attendance.length;
    const presentMarks = this.attendance.filter((a) => a.status === 'present').length;
    const lateMarks = this.attendance.filter((a) => a.status === 'late').length;
    const overallAttendanceRate =
      totalAttendanceMarks > 0
        ? Math.round(((presentMarks + lateMarks * 0.8) / totalAttendanceMarks) * 100)
        : 0;

    const studentRiskList = students.map((student) => {
      const stats = this.getStudentAttendanceStats(student.id);
      return {
        id: student.id,
        name: student.name,
        email: student.email,
        roll_no: student.roll_no || null,
        percentage: stats.percentage,
        isAtRisk: stats.percentage < 75,
        attended: stats.presentCount,
        total: stats.totalSessions,
      };
    });

    const sessionTrends = this.sessions.map((s) => {
      const records = this.attendance.filter((a) => a.session_id === s.id);
      const present = records.filter((a) => a.status === 'present').length;
      const late = records.filter((a) => a.status === 'late').length;
      const absent = records.filter((a) => a.status === 'absent').length;
      const doubts = this.doubts.filter((d) => d.session_id === s.id).length;
      const polls = this.polls.filter((p) => p.session_id === s.id);
      const pollVotes = this.pollResponses.filter((r) => polls.some((p) => p.id === r.poll_id)).length;

      return {
        id: s.id,
        title: s.title,
        course_code: s.course_code,
        date: s.scheduled_at.split('T')[0],
        present,
        late,
        absent,
        totalMarked: records.length,
        attendanceRate: records.length > 0 ? Math.round(((present + late * 0.8) / records.length) * 100) : 0,
        doubts,
        pollVotes,
      };
    });

    const courseStats = this.courses.map((c) => {
      const cSessions = this.sessions.filter((s) => s.course_code.toUpperCase() === c.code.toUpperCase());
      const cSessionIds = new Set(cSessions.map((s) => s.id));
      const cAttendance = this.attendance.filter((a) => cSessionIds.has(a.session_id));
      const cPresent = cAttendance.filter((a) => a.status === 'present').length;
      const cLate = cAttendance.filter((a) => a.status === 'late').length;
      const attendanceRate =
        cAttendance.length > 0 ? Math.round(((cPresent + cLate * 0.8) / cAttendance.length) * 100) : 0;
      const cPolls = this.polls.filter((p) => cSessionIds.has(p.session_id));
      const cPollIds = new Set(cPolls.map((p) => p.id));
      const cVotes = this.pollResponses.filter((r) => cPollIds.has(r.poll_id)).length;
      const cDoubts = this.doubts.filter((d) => cSessionIds.has(d.session_id)).length;
      const enrolledStudents = this.enrollments.filter((e) => e.course_id === c.id).length;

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

    const totalDoubts = this.doubts.length;
    const resolvedDoubts = this.doubts.filter((d) => d.is_resolved).length;
    const doubtResolutionRate = totalDoubts > 0 ? Math.round((resolvedDoubts / totalDoubts) * 100) : 0;

    const totalPolls = this.polls.length;
    const totalResponses = this.pollResponses.length;
    const avgResponsesPerPoll = totalPolls > 0 ? (totalResponses / totalPolls).toFixed(1) : '0';

    const maxPossibleVotes = totalPolls * Math.max(1, students.length);
    const pollParticipationRate =
      totalPolls > 0 && students.length > 0 ? Math.min(100, Math.round((totalResponses / maxPossibleVotes) * 100)) : 0;

    const engagementRate = Math.round(
      overallAttendanceRate * 0.5 + pollParticipationRate * 0.3 + doubtResolutionRate * 0.2
    );

    const syllabus = this.getSyllabusMappings();

    const totalQuizzes = this.quizzes.length;
    const totalQuizAttempts = this.quizSubmissions.length;
    const avgQuizScorePercent =
      totalQuizAttempts > 0
        ? Math.round(
            this.quizSubmissions.reduce(
              (sum, s) => sum + (s.total_points > 0 ? (s.score / s.total_points) * 100 : 0),
              0
            ) / totalQuizAttempts
          )
        : 0;

    return {
      totalStudents: students.length,
      totalCourses: this.courses.length,
      totalSessions: this.sessions.length,
      activeSessions: this.sessions.filter((s) => s.status === 'active').length,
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

  getStudentInsights(studentId) {
    const attendanceStats = this.getStudentAttendanceStats(studentId);
    const enrolledCourses = this.getAllCourses(studentId).filter((c) => c.is_enrolled);
    const availableCourses = this.getAllCourses(studentId).filter((c) => !c.is_enrolled);

    const myDoubts = this.doubts
      .filter((d) => d.student_id === studentId)
      .map((d) => {
        const sess = this.sessions.find((s) => s.id === d.session_id);
        return {
          ...d,
          course_code: sess ? sess.course_code : '',
          session_title: sess ? sess.title : 'Session',
        };
      });

    const myVotes = this.pollResponses
      .filter((r) => r.student_id === studentId)
      .map((r) => {
        const poll = this.polls.find((p) => p.id === r.poll_id);
        const sess = poll ? this.sessions.find((s) => s.id === poll.session_id) : null;
        return {
          poll_id: r.poll_id,
          question: poll ? poll.question : 'Classroom Poll',
          choice: r.response,
          course_code: sess ? sess.course_code : '',
          voted_at: r.created_at,
        };
      });

    const quizHistory = this.quizSubmissions
      .filter((s) => s.student_id === studentId)
      .map((s) => {
        const q = this.quizzes.find((quiz) => quiz.id === s.quiz_id);
        const sess = q ? this.sessions.find((se) => se.id === q.session_id) : null;
        return {
          quiz_id: s.quiz_id,
          title: q ? q.title : 'Classroom Quiz',
          course_code: sess ? sess.course_code : '',
          score: s.score,
          total_points: s.total_points,
          percentage: s.total_points > 0 ? Math.round((s.score / s.total_points) * 100) : 0,
          submitted_at: s.submitted_at,
        };
      })
      .sort((a, b) => new Date(b.submitted_at) - new Date(a.submitted_at));

    const avgMyQuizScorePercent =
      quizHistory.length > 0
        ? Math.round(quizHistory.reduce((sum, q) => sum + q.percentage, 0) / quizHistory.length)
        : 0;

    const enrolledCodes = this.getEnrolledCourseCodes(studentId);
    const relevantPolls = this.polls.filter((p) => {
      const s = this.sessions.find((sess) => sess.id === p.session_id);
      return s && (enrolledCodes.size === 0 || enrolledCodes.has(s.course_code.toUpperCase()));
    });

    const pollParticipationRate =
      relevantPolls.length > 0 ? Math.min(100, Math.round((myVotes.length / relevantPolls.length) * 100)) : 0;

    const personalEngagementScore = Math.round(
      attendanceStats.percentage * 0.6 + pollParticipationRate * 0.4
    );

    const syllabus = this.getSyllabusMappings();

    return {
      attendance: attendanceStats,
      enrolledCourses,
      availableCourses,
      myDoubtsCount: myDoubts.length,
      myResolvedDoubtsCount: myDoubts.filter((d) => d.is_resolved).length,
      myDoubts,
      myPollVotesCount: myVotes.length,
      availablePollsCount: relevantPolls.length,
      pollParticipationRate,
      pollHistory: myVotes,
      myQuizAttemptsCount: quizHistory.length,
      avgMyQuizScorePercent,
      quizHistory,
      personalEngagementScore,
      syllabus,
    };
  }
}

export const classpulseStore = new ClasspulseStore();
