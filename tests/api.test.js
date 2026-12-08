import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

const PORT = process.env.DEFAULT_APP_PORT || 3000;
const BASE_URL = process.env.TEST_API_URL || `http://127.0.0.1:${PORT}`;

function request(method, path, body = null, token = null, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const headers = { 'Content-Type': 'application/json', ...extraHeaders };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(
      url,
      { method, headers },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          let parsed;
          try {
            parsed = JSON.parse(data);
          } catch {
            parsed = data;
          }
          resolve({ status: res.statusCode, body: parsed, raw: data, headers: res.headers });
        });
      }
    );

    req.on('error', reject);
    if (body !== null) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

// Helper for raw Socket.IO v4 (Engine.IO v4) HTTP long-polling room-join verification
async function socketIoJoinRoom(token, sessionId) {
  // 1. Engine.IO handshake
  const hs = await request('GET', '/socket.io/?EIO=4&transport=polling');
  assert.equal(hs.status, 200, 'Socket.IO Engine.IO handshake should succeed');
  const openJson = JSON.parse(hs.raw.slice(1)); // strip leading '0'
  const sid = openJson.sid;
  assert.ok(sid, 'Handshake must return sid');

  // 2. Socket.IO CONNECT with JWT auth payload: 40{"token":"..."}
  const connectPacket = `40${JSON.stringify({ token })}`;
  const postConn = await request('POST', `/socket.io/?EIO=4&transport=polling&sid=${sid}`, connectPacket, null, {
    'Content-Type': 'text/plain;charset=UTF-8',
  });
  assert.equal(postConn.status, 200);

  // 3. Poll to receive Socket.IO CONNECT ack (40{"sid":...})
  const connAck = await request('GET', `/socket.io/?EIO=4&transport=polling&sid=${sid}`);
  assert.equal(connAck.status, 200);
  if (connAck.raw.includes('44')) {
    return { connected: false, raw: connAck.raw };
  }

  // 4. Emit session:join with ack id 1: 421["session:join",sessionId]
  const joinPacket = `421${JSON.stringify(['session:join', sessionId])}`;
  const postJoin = await request('POST', `/socket.io/?EIO=4&transport=polling&sid=${sid}`, joinPacket, null, {
    'Content-Type': 'text/plain;charset=UTF-8',
  });
  assert.equal(postJoin.status, 200);

  // 5. Poll for ack (431[...]) and/or session:error event
  const joinResp = await request('GET', `/socket.io/?EIO=4&transport=polling&sid=${sid}`);
  assert.equal(joinResp.status, 200);

  // Extract ack JSON from 431[...]
  const packets = joinResp.raw.split('\x1e');
  let ack = null;
  let sessionError = null;
  for (const pkt of packets) {
    if (pkt.startsWith('431')) {
      const arr = JSON.parse(pkt.slice(3));
      ack = arr[0];
    } else if (pkt.startsWith('42')) {
      const [ev, payload] = JSON.parse(pkt.slice(2));
      if (ev === 'session:error') sessionError = payload;
    }
  }

  // Disconnect cleanly (41)
  await request('POST', `/socket.io/?EIO=4&transport=polling&sid=${sid}`, '41', null, {
    'Content-Type': 'text/plain;charset=UTF-8',
  }).catch(() => {});

  return { connected: true, ack, sessionError, raw: joinResp.raw };
}

test('ClassPulse Enterprise 24-Scenario Verification Suite', async (t) => {
  let teacherToken = '';
  let teacher2Token = '';
  let studentToken = '';
  let student2Token = '';
  let studentId = 0;
  let createdCourseId = 0;
  let createdCourseCode = '';
  let createdSessionId = 0;
  let createdPollId = 0;
  let createdQuizId = 0;
  let createdQuizQuestions = [];
  let createdDoubtId = 0;

  // 1. Health & Security Headers
  await t.test('1. Health endpoint reports honest DB mode, Helmet headers, and zero credential leaks', async () => {
    const res = await request('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'healthy');
    assert.equal(res.body.projectName, 'ClassPulse');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.ok(['mysql', 'demo_fallback', 'unavailable_production'].includes(res.body.database.mode));
    assert.equal(typeof res.body.database.persistenceVerified, 'boolean');
    assert.equal(res.body.database.host, undefined);
    assert.equal(res.body.database.password, undefined);
  });

  // 2. Secure Student Registration Validation & Honest SMTP Gating
  await t.test('2. Registration blocks teacher signup (403), enforces strong password/roll_no (400), and never fakes OTP delivery when SMTP is unconfigured', async () => {
    const forbidTeacher = await request('POST', '/api/auth/register', {
      name: 'Imposter Faculty',
      email: `imposter_${Date.now()}@college.edu`,
      password: 'Password@123',
      confirm_password: 'Password@123',
      role: 'teacher',
      roll_no: 'FAC999',
    });
    assert.equal(forbidTeacher.status, 403);

    const weakPw = await request('POST', '/api/auth/register', {
      name: 'Weak Pass Student',
      email: `weak_${Date.now()}@student.edu`,
      password: 'simple',
      confirm_password: 'simple',
      role: 'student',
      roll_no: '21BCSE991',
    });
    assert.equal(weakPw.status, 400);

    const missingRoll = await request('POST', '/api/auth/register', {
      name: 'No Roll Student',
      email: `noroll_${Date.now()}@student.edu`,
      password: 'Password@123',
      confirm_password: 'Password@123',
      role: 'student',
    });
    assert.equal(missingRoll.status, 400);

    const dupExisting = await request('POST', '/api/auth/register', {
      name: 'Duplicate Priya',
      email: 'priya.patel@student.edu',
      password: 'Password@123',
      confirm_password: 'Password@123',
      role: 'student',
      roll_no: '21BCSE101',
    });
    assert.equal(dupExisting.status, 409);

    const health = await request('GET', '/api/health');
    const uniqueEmail = `student_${Date.now()}@student.edu`;
    const reg = await request('POST', '/api/auth/register', {
      name: 'Aman Gupta',
      email: uniqueEmail,
      password: 'Password@123',
      confirm_password: 'Password@123',
      role: 'student',
      roll_no: '21BCSE999',
    });

    if (health.body.email && health.body.email.configured) {
      assert.equal(reg.status, 201);
      assert.equal(reg.body.requiresVerification, true);
      assert.equal(reg.body.token, undefined, 'Registration must NEVER issue a JWT before email verification');
    } else {
      assert.equal(reg.status, 424, 'Server must fail honestly with 424 when SMTP is unconfigured');
      assert.equal(reg.body.code, 'SMTP_NOT_CONFIGURED');
    }
  });

  // 3. Faculty & Student Login
  await t.test('3. Faculty and Student accounts authenticate with bcrypt + JWT', async () => {
    const t1 = await request('POST', '/api/auth/login', {
      email: 'rajesh.sharma@college.edu',
      password: 'Password@123',
    });
    assert.equal(t1.status, 200);
    assert.equal(t1.body.user.role, 'teacher');
    teacherToken = t1.body.token;

    const t2 = await request('POST', '/api/auth/login', {
      email: 'ananya.iyer@college.edu',
      password: 'Password@123',
    });
    assert.equal(t2.status, 200);
    teacher2Token = t2.body.token;

    const s1 = await request('POST', '/api/auth/login', {
      email: 'priya.patel@student.edu',
      password: 'Password@123',
    });
    assert.equal(s1.status, 200);
    studentToken = s1.body.token;
    studentId = s1.body.user.id;

    const s2 = await request('POST', '/api/auth/login', {
      email: 'rahul.verma@student.edu',
      password: 'Password@123',
    });
    assert.equal(s2.status, 200);
    student2Token = s2.body.token;
  });

  // 4. Invalid Credentials Rejected
  await t.test('4. Invalid login credentials and missing auth tokens are rejected (401)', async () => {
    const badPass = await request('POST', '/api/auth/login', {
      email: 'rajesh.sharma@college.edu',
      password: 'WrongPassword!123',
    });
    assert.equal(badPass.status, 401);

    const noToken = await request('GET', '/api/sessions');
    assert.equal(noToken.status, 401);
  });

  // 5. Profile Update
  await t.test('5. Authenticated user can update profile details cleanly', async () => {
    const upd = await request(
      'PUT',
      '/api/auth/profile',
      { name: 'Priya Patel', department: 'CSE (AI & ML)', roll_no: '21BCSE104' },
      studentToken
    );
    assert.equal(upd.status, 200);
    assert.equal(upd.body.user.department, 'CSE (AI & ML)');
  });

  // 6. Role-Based Access Control (RBAC)
  await t.test('6. RBAC blocks students (403) from faculty rosters, analytics, schema, and admin mutations', async () => {
    assert.equal((await request('GET', '/api/attendance/session/1', null, studentToken)).status, 403);
    assert.equal((await request('GET', '/api/analytics/overview', null, studentToken)).status, 403);
    assert.equal((await request('GET', '/api/analytics/schema', null, studentToken)).status, 403);
    assert.equal((await request('GET', '/api/courses/roster/students', null, studentToken)).status, 403);
    assert.equal(
      (
        await request(
          'POST',
          '/api/courses',
          { code: 'HACK101', title: 'Unauthorized Course' },
          studentToken
        )
      ).status,
      403
    );
  });

  // 7. Course Creation, Editing & Ownership Verification
  await t.test('7. Faculty creates & edits own course; another faculty member is blocked (403) from editing it', async () => {
    createdCourseCode = `CS4${String(Date.now()).slice(-3)}`;
    const createRes = await request(
      'POST',
      '/api/courses',
      {
        code: createdCourseCode,
        title: 'Applied Machine Learning Systems',
        semester: 'Semester 6',
        department: 'Computer Science & Engineering',
      },
      teacherToken
    );
    assert.equal(createRes.status, 201);
    createdCourseId = createRes.body.course.id;

    // Another teacher cannot edit Rajesh's course
    const otherEdit = await request(
      'PUT',
      `/api/courses/${createdCourseId}`,
      { title: 'Hijacked Course Title' },
      teacher2Token
    );
    assert.equal(otherEdit.status, 403, 'Non-owning faculty must not edit another faculty member course');

    // Owner updates course successfully
    const ownEdit = await request(
      'PUT',
      `/api/courses/${createdCourseId}`,
      { title: 'Applied Machine Learning & MLOps', semester: 'Semester 7' },
      teacherToken
    );
    assert.equal(ownEdit.status, 200);
    assert.equal(ownEdit.body.course.title, 'Applied Machine Learning & MLOps');
    assert.equal(ownEdit.body.course.semester, 'Semester 7');
  });

  // 8. Course Enrollment, Duplicate Handling & Course Roster
  await t.test('8. Student enrolls in course, duplicate enroll handled cleanly, faculty inspects course roster', async () => {
    const enroll = await request('POST', `/api/courses/${createdCourseId}/enroll`, {}, studentToken);
    assert.equal(enroll.status, 201);
    assert.equal(enroll.body.alreadyEnrolled, false);

    const dupEnroll = await request('POST', `/api/courses/${createdCourseId}/enroll`, {}, studentToken);
    assert.equal(dupEnroll.status, 200);
    assert.equal(dupEnroll.body.alreadyEnrolled, true);

    const courseStudents = await request('GET', `/api/courses/${createdCourseId}/students`, null, teacherToken);
    assert.equal(courseStudents.status, 200);
    assert.ok(courseStudents.body.students.some((s) => s.id === studentId));
  });

  // 9. Session Creation, Editing & Lifecycle
  await t.test('9. Faculty creates session, edits title/schedule via PUT, and starts live session', async () => {
    const createSess = await request(
      'POST',
      '/api/sessions',
      {
        title: 'Regularization & Optimization Draft',
        course_code: createdCourseCode,
        scheduled_at: new Date().toISOString(),
      },
      teacherToken
    );
    assert.equal(createSess.status, 201);
    createdSessionId = createSess.body.session.id;

    const editSess = await request(
      'PUT',
      `/api/sessions/${createdSessionId}`,
      { title: 'Regularization & Optimization Live Lab' },
      teacherToken
    );
    assert.equal(editSess.status, 200);
    assert.equal(editSess.body.session.title, 'Regularization & Optimization Live Lab');

    // Early check-in rejected before session is live
    const earlyCheckIn = await request('POST', `/api/attendance/session/${createdSessionId}/checkin`, {}, studentToken);
    assert.equal(earlyCheckIn.status, 400);

    const startRes = await request(
      'PATCH',
      `/api/sessions/${createdSessionId}/status`,
      { status: 'active' },
      teacherToken
    );
    assert.equal(startRes.status, 200);
    assert.equal(startRes.body.session.attendance_open, true);
  });

  // 10. Session Enrollment IDOR Protection (REST)
  await t.test('10. Unenrolled student is blocked (403) from viewing session, polls, doubts, quizzes, and check-in', async () => {
    assert.equal((await request('GET', `/api/sessions/${createdSessionId}`, null, student2Token)).status, 403);
    assert.equal((await request('GET', `/api/polls/session/${createdSessionId}`, null, student2Token)).status, 403);
    assert.equal((await request('GET', `/api/doubts/session/${createdSessionId}`, null, student2Token)).status, 403);
    assert.equal((await request('GET', `/api/quizzes/session/${createdSessionId}`, null, student2Token)).status, 403);
    assert.equal(
      (await request('POST', `/api/attendance/session/${createdSessionId}/checkin`, {}, student2Token)).status,
      403
    );
  });

  // 11. Attendance Self Check-In & Duplicate Prevention
  await t.test('11. Enrolled student checks in as Present (201) and duplicate check-in returns 409', async () => {
    const checkIn = await request('POST', `/api/attendance/session/${createdSessionId}/checkin`, {}, studentToken);
    assert.equal(checkIn.status, 201);
    assert.equal(checkIn.body.record.status, 'present');

    const dup = await request('POST', `/api/attendance/session/${createdSessionId}/checkin`, {}, studentToken);
    assert.equal(dup.status, 409);
  });

  // 12. Attendance Audit Trail & Window Control
  await t.test('12. Faculty override records attendance audit entry and window can be closed', async () => {
    const override = await request(
      'POST',
      `/api/attendance/session/${createdSessionId}`,
      { studentId, status: 'late', reason: 'Verified late entry at lab desk' },
      teacherToken
    );
    assert.equal(override.status, 200);

    const audit = await request('GET', `/api/attendance/session/${createdSessionId}/audit`, null, teacherToken);
    assert.equal(audit.status, 200);
    assert.ok(audit.body.logs.length >= 1);
    assert.equal(audit.body.logs[0].previous_status, 'present');
    assert.equal(audit.body.logs[0].new_status, 'late');

    const closeWin = await request(
      'PATCH',
      `/api/sessions/${createdSessionId}/attendance-window`,
      { is_open: false },
      teacherToken
    );
    assert.equal(closeWin.status, 200);
    assert.equal(closeWin.body.session.attendance_open, false);
  });

  // 13. Live Poll Creation & Enrollment Voting
  await t.test('13. Faculty launches poll; unenrolled student blocked (403); enrolled student votes (201)', async () => {
    const createPoll = await request(
      'POST',
      `/api/polls/session/${createdSessionId}`,
      {
        question: 'Which regularization induces exact weight sparsity?',
        options: ['L1 (Lasso)', 'L2 (Ridge)', 'Dropout', 'BatchNorm'],
      },
      teacherToken
    );
    assert.equal(createPoll.status, 201);
    createdPollId = createPoll.body.poll.id;

    const unenrolledVote = await request(
      'POST',
      `/api/polls/${createdPollId}/respond`,
      { response: 'L1 (Lasso)' },
      student2Token
    );
    assert.equal(unenrolledVote.status, 403);

    const vote = await request(
      'POST',
      `/api/polls/${createdPollId}/respond`,
      { response: 'L1 (Lasso)' },
      studentToken
    );
    assert.equal(vote.status, 201);
  });

  // 14. Poll Duplicate Prevention, Close & Delete
  await t.test('14. Duplicate poll vote rejected (409), poll closes/reopens, and deletes cleanly', async () => {
    const dupVote = await request(
      'POST',
      `/api/polls/${createdPollId}/respond`,
      { response: 'L2 (Ridge)' },
      studentToken
    );
    assert.equal(dupVote.status, 409);

    const closePoll = await request(
      'PATCH',
      `/api/polls/${createdPollId}/status`,
      { is_active: false },
      teacherToken
    );
    assert.equal(closePoll.status, 200);
    assert.equal(closePoll.body.poll.is_active, false);

    const delPoll = await request('DELETE', `/api/polls/${createdPollId}`, null, teacherToken);
    assert.equal(delPoll.status, 200);
  });

  // 15. Quiz Creation & Anti-Cheat Answer Hiding
  await t.test('15. Faculty creates quiz; student fetch hides correct_option before submission (anti-cheat)', async () => {
    const createQuiz = await request(
      'POST',
      `/api/quizzes/session/${createdSessionId}`,
      {
        title: 'ML Regularization Concept Check',
        description: '2-question live verification quiz',
        time_limit_minutes: 10,
        questions: [
          {
            question: 'Which norm creates sparse feature weights?',
            options: ['L1 Norm', 'L2 Norm', 'Frobenius Norm'],
            correct_option: 0,
            points: 10,
          },
          {
            question: 'Dropout is primarily applied during which phase?',
            options: ['Inference only', 'Training phase', 'Data preprocessing'],
            correct_option: 1,
            points: 10,
          },
        ],
      },
      teacherToken
    );
    assert.equal(createQuiz.status, 201);
    createdQuizId = createQuiz.body.quiz.id;
    createdQuizQuestions = createQuiz.body.quiz.questions;
    assert.equal(createdQuizQuestions.length, 2);

    // Student views quiz BEFORE submitting -> correct_option MUST NOT be exposed
    const studentFetch = await request('GET', `/api/quizzes/session/${createdSessionId}`, null, studentToken);
    assert.equal(studentFetch.status, 200);
    const quizForStudent = studentFetch.body.quizzes.find((q) => q.id === createdQuizId);
    assert.ok(quizForStudent);
    assert.equal(quizForStudent.questions[0].correct_option, undefined, 'Must hide correct_option before submit');
    assert.equal(quizForStudent.questions[1].correct_option, undefined, 'Must hide correct_option before submit');

    // Faculty views quiz -> correct_option IS visible for authoring/review
    const teacherFetch = await request('GET', `/api/quizzes/session/${createdSessionId}`, null, teacherToken);
    assert.equal(teacherFetch.status, 200);
    const quizForTeacher = teacherFetch.body.quizzes.find((q) => q.id === createdQuizId);
    assert.equal(quizForTeacher.questions[0].correct_option, 0);
  });

  // 16. Quiz Submission, Server-Side Scoring, Duplicate 409 & Results Scoreboard
  await t.test('16. Enrolled student submits quiz (server-graded), duplicate blocked (409), faculty views scoreboard', async () => {
    const answers = {
      [createdQuizQuestions[0].id]: 0, // Correct (10 pts)
      [createdQuizQuestions[1].id]: 0, // Wrong (0 pts)
    };

    // Unenrolled student cannot submit -> 403
    const unenrolledSub = await request('POST', `/api/quizzes/${createdQuizId}/submit`, { answers }, student2Token);
    assert.equal(unenrolledSub.status, 403);

    // Enrolled student submits -> 201 with 10/20 (50%)
    const subRes = await request('POST', `/api/quizzes/${createdQuizId}/submit`, { answers }, studentToken);
    assert.equal(subRes.status, 201);
    assert.equal(subRes.body.submission.score, 10);
    assert.equal(subRes.body.submission.total_points, 20);
    assert.equal(subRes.body.submission.percentage, 50);

    // Duplicate attempt rejected -> 409
    const dupSub = await request('POST', `/api/quizzes/${createdQuizId}/submit`, { answers }, studentToken);
    assert.equal(dupSub.status, 409);

    // Student can now see correct_option in review after submitting
    const postSubFetch = await request('GET', `/api/quizzes/session/${createdSessionId}`, null, studentToken);
    const reviewedQuiz = postSubFetch.body.quizzes.find((q) => q.id === createdQuizId);
    assert.equal(reviewedQuiz.questions[0].correct_option, 0);

    // Faculty inspects scoreboard results
    const resultsRes = await request('GET', `/api/quizzes/${createdQuizId}/results`, null, teacherToken);
    assert.equal(resultsRes.status, 200);
    assert.equal(resultsRes.body.attemptsCount, 1);
    assert.equal(resultsRes.body.averageScorePercent, 50);

    // Student blocked from viewing full scoreboard (403)
    const studentResultsAttempt = await request('GET', `/api/quizzes/${createdQuizId}/results`, null, studentToken);
    assert.equal(studentResultsAttempt.status, 403);
  });

  // 17. Quiz Close & Reject Submissions on Closed Quiz
  await t.test('17. Closing quiz blocks further attempts (400) and quiz can be deleted', async () => {
    const closeQuiz = await request(
      'PATCH',
      `/api/quizzes/${createdQuizId}/status`,
      { is_active: false },
      teacherToken
    );
    assert.equal(closeQuiz.status, 200);
    assert.equal(closeQuiz.body.quiz.is_active, false);

    // Enroll student2 so enrollment check passes, then confirm closed quiz returns 400
    await request('POST', `/api/courses/${createdCourseId}/enroll`, {}, student2Token);
    const closedSub = await request(
      'POST',
      `/api/quizzes/${createdQuizId}/submit`,
      { answers: { [createdQuizQuestions[0].id]: 0 } },
      student2Token
    );
    assert.equal(closedSub.status, 400);
  });

  // 18. Doubt Submission & Faculty Resolution
  await t.test('18. Enrolled student submits doubt and faculty resolves with official explanation', async () => {
    const ask = await request(
      'POST',
      `/api/doubts/session/${createdSessionId}`,
      { question: 'Why does L1 regularization produce sparse feature weights at diamond corners?' },
      studentToken
    );
    assert.equal(ask.status, 201);
    createdDoubtId = ask.body.doubt.id;

    const resolve = await request(
      'PATCH',
      `/api/doubts/${createdDoubtId}/resolve`,
      { answer: 'The L1 constraint ball has sharp corners directly on the coordinate axes where weights equal zero.' },
      teacherToken
    );
    assert.equal(resolve.status, 200);
    assert.equal(resolve.body.doubt.is_resolved, true);
  });

  // 19. Student Analytics & Quiz History Isolation
  await t.test('19. Student analytics returns personal attendance, polls, doubts, and quiz history without classmate leaks', async () => {
    const res = await request('GET', '/api/analytics/student', null, studentToken);
    assert.equal(res.status, 200);
    assert.ok(res.body.insights.attendance);
    assert.ok(Array.isArray(res.body.insights.quizHistory));
    assert.ok(res.body.insights.myQuizAttemptsCount >= 1);
    assert.equal(res.body.insights.studentRiskList, undefined);
  });

  // 20. Faculty Analytics Overview (including Quiz Metrics)
  await t.test('20. Faculty analytics returns real attendance, engagement, poll, doubt, and quiz statistics', async () => {
    const res = await request('GET', '/api/analytics/overview', null, teacherToken);
    assert.equal(res.status, 200);
    assert.ok(res.body.analytics.totalStudents > 0);
    assert.ok(res.body.analytics.totalQuizzes >= 1);
    assert.ok(res.body.analytics.totalQuizAttempts >= 1);
    assert.ok(typeof res.body.analytics.avgQuizScorePercent === 'number');
    assert.ok(Array.isArray(res.body.analytics.courseStats));
  });

  // 21. GSS302 Syllabus Mapping & Progress Toggle
  await t.test('21. GSS302 syllabus returns 3 modules and faculty can toggle completion status', async () => {
    const syllabus = await request('GET', '/api/syllabus', null, teacherToken);
    assert.equal(syllabus.status, 200);
    assert.equal(syllabus.body.items.length, 3);

    const toggle = await request('PATCH', '/api/syllabus/3', { is_completed: true }, teacherToken);
    assert.equal(toggle.status, 200);
    assert.equal(toggle.body.topic.is_completed, true);
    await request('PATCH', '/api/syllabus/3', { is_completed: false }, teacherToken);
  });

  // 22. Socket.IO Room Authorization (Enrolled Succeeds, Unenrolled Rejected!)
  await t.test('22. Socket.IO authenticates JWT and enforces enrollment authorization on session:join', async () => {
    // Create a fresh course & session that ONLY faculty has (student2 is NOT enrolled)
    const privateCourseCode = `PRIV${String(Date.now()).slice(-3)}`;
    const cRes = await request(
      'POST',
      '/api/courses',
      { code: privateCourseCode, title: 'Private Seminar Course', semester: 'Semester 8' },
      teacherToken
    );
    assert.equal(cRes.status, 201);

    const sRes = await request(
      'POST',
      '/api/sessions',
      { title: 'Restricted Access Seminar', course_code: privateCourseCode, scheduled_at: new Date().toISOString() },
      teacherToken
    );
    assert.equal(sRes.status, 201);
    const restrictedSessionId = sRes.body.session.id;

    // Unenrolled student tries to join Socket.IO room -> MUST BE REJECTED
    const denied = await socketIoJoinRoom(student2Token, restrictedSessionId);
    assert.equal(denied.connected, true);
    assert.ok(denied.ack && denied.ack.ok === false, 'Unenrolled student must receive ok:false on session:join');
    assert.equal(denied.ack.status, 403);

    // Faculty joins the same Socket.IO room -> MUST SUCCEED
    const allowedFaculty = await socketIoJoinRoom(teacherToken, restrictedSessionId);
    assert.equal(allowedFaculty.connected, true);
    assert.ok(allowedFaculty.ack && allowedFaculty.ack.ok === true, 'Faculty must be allowed to join session room');

    // Enrolled student joins createdSessionId -> MUST SUCCEED
    const allowedStudent = await socketIoJoinRoom(studentToken, createdSessionId);
    assert.equal(allowedStudent.connected, true);
    assert.ok(allowedStudent.ack && allowedStudent.ack.ok === true, 'Enrolled student must be allowed to join session room');

    // Cleanup restricted session
    await request('DELETE', `/api/sessions/${restrictedSessionId}`, null, teacherToken);
  });

  // 23. Production MySQL Persistence Policy Enforcement (Unit Check)
  await t.test('23. Production persistence policy disables silent fallback unless ALLOW_DEMO_FALLBACK=true', async () => {
    const dbMod = await import('../backend/config/database.js');
    const prevEnv = process.env.NODE_ENV;
    const prevAllow = process.env.ALLOW_DEMO_FALLBACK;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.ALLOW_DEMO_FALLBACK;
      assert.equal(
        dbMod.isDemoFallbackAllowed(),
        false,
        'Production mode must forbid silent in-memory fallback by default'
      );

      process.env.ALLOW_DEMO_FALLBACK = 'true';
      assert.equal(
        dbMod.isDemoFallbackAllowed(),
        true,
        'Explicit ALLOW_DEMO_FALLBACK=true enables demo mode intentionally'
      );
    } finally {
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
      if (prevAllow === undefined) delete process.env.ALLOW_DEMO_FALLBACK;
      else process.env.ALLOW_DEMO_FALLBACK = prevAllow;
    }
  });

  // 24. Session Cancel/Delete, Logout Token Revocation & Explicit JSON 404
  await t.test('24. Session cancel/delete, JWT logout revocation (401), and clean JSON 404 verified', async () => {
    const cancelRes = await request(
      'PATCH',
      `/api/sessions/${createdSessionId}/status`,
      { status: 'cancelled' },
      teacherToken
    );
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.session.status, 'cancelled');

    const delQuiz = await request('DELETE', `/api/quizzes/${createdQuizId}`, null, teacherToken);
    assert.equal(delQuiz.status, 200);

    const delSess = await request('DELETE', `/api/sessions/${createdSessionId}`, null, teacherToken);
    assert.equal(delSess.status, 200);

    // Revoke student2Token via /api/auth/logout and verify immediate rejection
    const logoutRes = await request('POST', '/api/auth/logout', {}, student2Token);
    assert.equal(logoutRes.status, 200);

    const postLogoutMe = await request('GET', '/api/auth/me', null, student2Token);
    assert.equal(postLogoutMe.status, 401);

    const notFound = await request('GET', '/api/does-not-exist');
    assert.equal(notFound.status, 404);
    assert.ok(notFound.body.error);
  });
});
