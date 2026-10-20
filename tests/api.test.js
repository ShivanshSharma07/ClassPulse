import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.TEST_API_URL || `http://localhost:${PORT}`;

// Helper for making API HTTP requests
function request(method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(
      url,
      {
        method,
        headers,
      },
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
          resolve({ status: res.statusCode, body: parsed });
        });
      }
    );

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

test('ClassPulse Core API Test Suite', async (t) => {
  let teacherToken = '';
  let studentToken = '';
  let studentId = 0;
  let createdSessionId = 0;
  let createdPollId = 0;

  await t.test('1. Health Endpoint verifies database status accurately', async () => {
    const res = await request('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'healthy');
    assert.ok(res.body.database, 'Database info should be present');
    assert.equal(res.body.database.database, 'classpulse_db');
  });

  await t.test('2. Authentication: Real /api/auth/login as Teacher Dr. Rajesh Sharma', async () => {
    const res = await request('POST', '/api/auth/login', {
      email: 'rajesh.sharma@college.edu',
      password: 'Password@123',
    });
    assert.equal(res.status, 200);
    assert.ok(res.body.token, 'Teacher JWT token should be returned');
    assert.equal(res.body.user.role, 'teacher');
    assert.equal(res.body.user.email, 'rajesh.sharma@college.edu');
    teacherToken = res.body.token;
  });

  await t.test('3. Authentication: Real /api/auth/login as Student Priya Patel', async () => {
    const res = await request('POST', '/api/auth/login', {
      email: 'priya.patel@student.edu',
      password: 'Password@123',
    });
    assert.equal(res.status, 200);
    assert.ok(res.body.token, 'Student JWT token should be returned');
    assert.equal(res.body.user.role, 'student');
    assert.equal(res.body.user.email, 'priya.patel@student.edu');
    studentToken = res.body.token;
    studentId = res.body.user.id;
  });

  await t.test('3b. Authentication: Real /api/auth/login as Student Rahul Verma', async () => {
    const res = await request('POST', '/api/auth/login', {
      email: 'rahul.verma@student.edu',
      password: 'Password@123',
    });
    assert.equal(res.status, 200);
    assert.ok(res.body.token, 'Student JWT token should be returned');
    assert.equal(res.body.user.role, 'student');
    assert.equal(res.body.user.name, 'Rahul Verma');
  });

  await t.test('3c. Authentication: Rejects incorrect password on /api/auth/login', async () => {
    const res = await request('POST', '/api/auth/login', {
      email: 'rajesh.sharma@college.edu',
      password: 'WrongPassword999!',
    });
    assert.equal(res.status, 401, 'Should reject invalid password');
  });

  await t.test('4. Security: Public registration forbids teacher role', async () => {
    const res = await request('POST', '/api/auth/register', {
      name: 'Unauthorized Teacher',
      email: 'imposter@college.edu',
      password: 'Password@123',
      role: 'teacher',
    });
    assert.equal(res.status, 403, 'Should reject teacher self-registration');
  });

  await t.test('5. Security: Student registration succeeds and rejects duplicate email', async () => {
    const testEmail = `newstudent_${Date.now()}@student.edu`;
    const regRes = await request('POST', '/api/auth/register', {
      name: 'Aman Gupta',
      email: testEmail,
      password: 'Password@123',
      role: 'student',
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.user.email, testEmail);

    // Duplicate test
    const dupRes = await request('POST', '/api/auth/register', {
      name: 'Aman Gupta Clone',
      email: testEmail,
      password: 'Password@123',
    });
    assert.equal(dupRes.status, 409, 'Should reject duplicate email');
  });

  await t.test('6. Authorization: Student cannot create classroom session', async () => {
    const res = await request(
      'POST',
      '/api/sessions',
      {
        title: 'Unauthorized Class',
        course_code: 'CS999',
        scheduled_at: new Date().toISOString(),
      },
      studentToken
    );
    assert.equal(res.status, 403, 'Student should be forbidden from creating sessions');
  });

  await t.test('7. Teacher creates a classroom session', async () => {
    const res = await request(
      'POST',
      '/api/sessions',
      {
        title: 'Neural Networks: Backpropagation & Optimization',
        course_code: 'CS402-AI',
        scheduled_at: new Date().toISOString(),
      },
      teacherToken
    );
    assert.equal(res.status, 201);
    assert.ok(res.body.session.id);
    createdSessionId = res.body.session.id;
  });

  await t.test('8. Attendance Management: Teacher marks student attendance', async () => {
    const res = await request(
      'POST',
      `/api/attendance/session/${createdSessionId}`,
      {
        studentId,
        status: 'present',
      },
      teacherToken
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.record.status, 'present');
  });

  await t.test('9. Attendance Management: Student views their attendance stats', async () => {
    const res = await request('GET', '/api/attendance/student', null, studentToken);
    assert.equal(res.status, 200);
    assert.ok(res.body.stats.percentage >= 0);
  });

  await t.test('10. Classroom Polls: Teacher launches a poll', async () => {
    const res = await request(
      'POST',
      `/api/polls/session/${createdSessionId}`,
      {
        question: 'Which optimizer implements adaptive learning rates per parameter?',
        options: ['SGD with Momentum', 'Adam Optimizer', 'Standard SGD', 'Batch Gradient Descent'],
      },
      teacherToken
    );
    assert.equal(res.status, 201);
    assert.ok(res.body.poll.id);
    createdPollId = res.body.poll.id;
  });

  await t.test('11. Classroom Polls: Student votes in poll and duplicate is rejected', async () => {
    const voteRes = await request(
      'POST',
      `/api/polls/${createdPollId}/respond`,
      { response: 'Adam Optimizer' },
      studentToken
    );
    assert.equal(voteRes.status, 201);

    // Duplicate vote attempt
    const dupVoteRes = await request(
      'POST',
      `/api/polls/${createdPollId}/respond`,
      { response: 'SGD with Momentum' },
      studentToken
    );
    assert.equal(dupVoteRes.status, 400, 'Duplicate voting must be rejected');
  });

  await t.test('12. Student Doubts: Student asks doubt and Teacher resolves it', async () => {
    const askRes = await request(
      'POST',
      `/api/doubts/session/${createdSessionId}`,
      { question: 'What is the vanishing gradient problem with sigmoid activations?' },
      studentToken
    );
    assert.equal(askRes.status, 201);
    const doubtId = askRes.body.doubt.id;

    const resolveRes = await request(
      'PATCH',
      `/api/doubts/${doubtId}/resolve`,
      { answer: 'The derivative of sigmoid maxes out at 0.25, causing gradients to diminish exponentially through deep layers.' },
      teacherToken
    );
    assert.equal(resolveRes.status, 200);
    assert.equal(resolveRes.body.doubt.is_resolved, true);
  });

  await t.test('13. Learning Analytics Overview endpoint returns verified metrics', async () => {
    const res = await request('GET', '/api/analytics/overview', null, teacherToken);
    assert.equal(res.status, 200);
    assert.ok(res.body.analytics.totalStudents > 0);
    assert.ok(Array.isArray(res.body.analytics.studentRiskList));
    assert.ok(Array.isArray(res.body.analytics.sessionTrends));
  });
});
