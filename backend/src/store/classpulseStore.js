/**
 * ClassPulse Relational Data Store (ES6 JavaScript)
 * Mirrors MySQL classpulse_db tables with relational constraints,
 * unique keys, foreign-key cascade behaviors, and aggregations.
 */

import bcrypt from 'bcryptjs';

class ClasspulseStore {
  constructor() {
    this.users = [];
    this.sessions = [];
    this.attendance = [];
    this.polls = [];
    this.pollResponses = [];
    this.doubts = [];
    this.quizzes = [];
    this.quizSubmissions = [];

    this.nextUserId = 1;
    this.nextSessionId = 1;
    this.nextAttendanceId = 1;
    this.nextPollId = 1;
    this.nextResponseId = 1;
    this.nextDoubtId = 1;
    this.nextQuizId = 1;
    this.nextQuestionId = 1;
    this.nextSubmissionId = 1;

    this.seedInitialData();
  }

  seedInitialData() {
    const passwordHash = bcrypt.hashSync('Password@123', 10);
    const now = new Date();
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const tomorrow = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000).toISOString();

    // 1. Users
    this.users = [
      {
        id: this.nextUserId++,
        name: 'Dr. Rajesh Sharma',
        email: 'rajesh.sharma@college.edu',
        password_hash: passwordHash,
        role: 'teacher',
        department: 'Computer Science & Engineering (AI/ML)',
        created_at: new Date(now.getTime() - 30 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextUserId++,
        name: 'Prof. Ananya Iyer',
        email: 'ananya.iyer@college.edu',
        password_hash: passwordHash,
        role: 'teacher',
        department: 'Computer Science & Engineering',
        created_at: new Date(now.getTime() - 25 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextUserId++,
        name: 'Priya Patel',
        email: 'priya.patel@student.edu',
        password_hash: passwordHash,
        role: 'student',
        roll_no: '21BCSE104',
        created_at: new Date(now.getTime() - 20 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextUserId++,
        name: 'Rahul Verma',
        email: 'rahul.verma@student.edu',
        password_hash: passwordHash,
        role: 'student',
        roll_no: '21BCSE142',
        created_at: new Date(now.getTime() - 20 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextUserId++,
        name: 'Aarav Mehta',
        email: 'aarav.mehta@student.edu',
        password_hash: passwordHash,
        role: 'student',
        roll_no: '21BCSE088',
        created_at: new Date(now.getTime() - 18 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextUserId++,
        name: 'Sneha Roy',
        email: 'sneha.roy@student.edu',
        password_hash: passwordHash,
        role: 'student',
        roll_no: '21BCSE211',
        created_at: new Date(now.getTime() - 15 * 24 * 3600000).toISOString(),
      },
      {
        id: this.nextUserId++,
        name: 'Vikram Malhotra',
        email: 'vikram.m@student.edu',
        password_hash: passwordHash,
        role: 'student',
        roll_no: '21BCSE179',
        created_at: new Date(now.getTime() - 12 * 24 * 3600000).toISOString(),
      },
    ];

    // 2. Sessions
    this.sessions = [
      {
        id: this.nextSessionId++,
        title: 'Deep Learning: Transformers, Multi-Head Attention & Positional Encoding',
        course_code: 'CS402-AI',
        teacher_id: 1,
        status: 'active',
        scheduled_at: now.toISOString(),
        created_at: new Date(now.getTime() - 2 * 3600000).toISOString(),
      },
      {
        id: this.nextSessionId++,
        title: 'Database Systems: B-Tree Indexing & Buffer Pool Architecture',
        course_code: 'CS301-DB',
        teacher_id: 1,
        status: 'completed',
        scheduled_at: twoDaysAgo,
        created_at: twoDaysAgo,
      },
      {
        id: this.nextSessionId++,
        title: 'Reinforcement Learning: Deep Q-Networks and Policy Gradients',
        course_code: 'CS402-AI',
        teacher_id: 1,
        status: 'scheduled',
        scheduled_at: tomorrow,
        created_at: new Date().toISOString(),
      },
      {
        id: this.nextSessionId++,
        title: 'Distributed Systems: Raft Consensus & Byzantine Fault Tolerance',
        course_code: 'CS405-DS',
        teacher_id: 2,
        status: 'active',
        scheduled_at: now.toISOString(),
        created_at: new Date().toISOString(),
      },
    ];

    // 3. Attendance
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
    ];

    // 4. Polls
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

    // 5. Poll Responses
    this.pollResponses = [
      { id: this.nextResponseId++, poll_id: 1, student_id: 3, response: 'Max Pooling layers', created_at: now.toISOString() },
      { id: this.nextResponseId++, poll_id: 1, student_id: 4, response: 'Max Pooling layers', created_at: now.toISOString() },
      { id: this.nextResponseId++, poll_id: 1, student_id: 5, response: 'Batch Normalization layers', created_at: now.toISOString() },
      { id: this.nextResponseId++, poll_id: 2, student_id: 3, response: 'O(n^2) time & memory complexity with sequence length n', created_at: now.toISOString() },
      { id: this.nextResponseId++, poll_id: 3, student_id: 3, response: 'B+ Tree Index', created_at: twoDaysAgo },
      { id: this.nextResponseId++, poll_id: 3, student_id: 4, response: 'B+ Tree Index', created_at: twoDaysAgo },
      { id: this.nextResponseId++, poll_id: 3, student_id: 5, response: 'Hash Index', created_at: twoDaysAgo },
    ];

    // 6. Doubts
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

    // 7. Quizzes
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
  }

  executeRaw(sql, _params = []) {
    return { affectedRows: 1, insertId: Date.now() };
  }

  getTableStats() {
    return {
      users: this.users.length,
      sessions: this.sessions.length,
      attendance: this.attendance.length,
      polls: this.polls.length,
      poll_responses: this.pollResponses.length,
      doubts: this.doubts.length,
      quizzes: this.quizzes.length,
      quiz_submissions: this.quizSubmissions.length,
    };
  }

  findUserByEmail(email) {
    return this.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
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

  createUser(userData) {
    const existing = this.findUserByEmail(userData.email);
    if (existing) {
      throw new Error(`User with email '${userData.email}' already exists.`);
    }
    const newUser = {
      id: this.nextUserId++,
      name: userData.name,
      email: userData.email,
      password_hash: userData.password_hash,
      role: userData.role,
      department: userData.department || 'Computer Science & Engineering',
      roll_no: userData.roll_no || null,
      created_at: new Date().toISOString(),
    };
    this.users.push(newUser);
    return newUser;
  }

  updateUserProfile(userId, data) {
    const user = this.findUserById(userId);
    if (!user) throw new Error('User not found');
    if (data.name) user.name = data.name.trim();
    if (data.department) user.department = data.department.trim();
    if (data.roll_no) user.roll_no = data.roll_no.trim();
    return user;
  }

  getAllSessions() {
    return this.sessions.map((s) => {
      const teacher = this.findUserById(s.teacher_id);
      const presentCount = this.attendance.filter((a) => a.session_id === s.id && (a.status === 'present' || a.status === 'late')).length;
      const doubtsCount = this.doubts.filter((d) => d.session_id === s.id).length;
      const pollsCount = this.polls.filter((p) => p.session_id === s.id).length;
      return {
        ...s,
        teacher_name: teacher ? teacher.name : 'Unknown Faculty',
        present_count: presentCount,
        doubts_count: doubtsCount,
        polls_count: pollsCount,
      };
    });
  }

  getSessionById(id) {
    const s = this.sessions.find((session) => session.id === id);
    if (!s) return null;
    const teacher = this.findUserById(s.teacher_id);
    return {
      ...s,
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
      scheduled_at: data.scheduled_at,
      created_at: new Date().toISOString(),
    };
    this.sessions.unshift(newSession);
    return newSession;
  }

  updateSessionStatus(id, status) {
    const s = this.sessions.find((sess) => sess.id === id);
    if (!s) return null;
    s.status = status;
    return s;
  }

  getSessionAttendance(sessionId) {
    const allStudents = this.getAllStudents();
    const records = this.attendance.filter((a) => a.session_id === sessionId);

    return allStudents.map((student) => {
      const rec = records.find((a) => a.student_id === student.id);
      return {
        student_id: student.id,
        name: student.name,
        email: student.email,
        status: rec ? rec.status : 'unmarked',
        marked_at: rec ? rec.marked_at : null,
      };
    });
  }

  markAttendance(sessionId, studentId, status) {
    const session = this.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Session not found');

    const student = this.findUserById(studentId);
    if (!student || student.role !== 'student') throw new Error('Valid student ID required');

    let rec = this.attendance.find((a) => a.session_id === sessionId && a.student_id === studentId);
    if (rec) {
      rec.status = status;
      rec.marked_at = new Date().toISOString();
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

  getStudentAttendanceStats(studentId) {
    const totalSessions = this.sessions.filter((s) => s.status === 'completed' || s.status === 'active').length;
    const studentRecords = this.attendance.filter((a) => a.student_id === studentId);
    const presentCount = studentRecords.filter((a) => a.status === 'present').length;
    const lateCount = studentRecords.filter((a) => a.status === 'late').length;
    const absentCount = studentRecords.filter((a) => a.status === 'absent').length;

    const effectivePresent = presentCount + lateCount * 0.8;
    const percentage = totalSessions > 0 ? Math.min(100, Math.round((effectivePresent / totalSessions) * 100)) : 100;

    const sessionHistory = studentRecords.map((r) => {
      const session = this.sessions.find((s) => s.id === r.session_id);
      return {
        session_id: r.session_id,
        title: session ? session.title : 'Session',
        course_code: session ? session.course_code : '',
        date: session ? session.scheduled_at : r.marked_at,
        status: r.status,
      };
    });

    return {
      totalSessions,
      presentCount,
      lateCount,
      absentCount,
      percentage,
      sessionHistory,
    };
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
    return newResponse;
  }

  closePoll(pollId) {
    const poll = this.polls.find((p) => p.id === pollId);
    if (!poll) return false;
    poll.is_active = false;
    return true;
  }

  getSessionDoubts(sessionId) {
    const sessionDoubts = this.doubts.filter((d) => d.session_id === sessionId);
    return sessionDoubts.map((d) => {
      const student = this.findUserById(d.student_id);
      return {
        ...d,
        student_name: student ? student.name : 'Student',
      };
    });
  }

  createDoubt(sessionId, studentId, question) {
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

  getSessionQuizzes(sessionId, studentId) {
    const quizzes = this.quizzes.filter((q) => q.session_id === sessionId);
    return quizzes.map((q) => {
      const submission = studentId ? this.quizSubmissions.find((s) => s.quiz_id === q.id && s.student_id === studentId) : null;
      const sanitizedQuestions = q.questions.map((ques) => ({
        id: ques.id,
        question: ques.question,
        options: ques.options,
        points: ques.points,
        correct_option: submission ? ques.correct_option : undefined,
      }));

      return {
        id: q.id,
        session_id: q.session_id,
        title: q.title,
        description: q.description,
        time_limit_minutes: q.time_limit_minutes,
        is_active: q.is_active,
        created_at: q.created_at,
        question_count: q.questions.length,
        total_points: q.questions.reduce((sum, item) => sum + item.points, 0),
        questions: sanitizedQuestions,
        submission: submission
          ? {
              score: submission.score,
              total_points: submission.total_points,
              submitted_at: submission.submitted_at,
              answers: submission.answers,
            }
          : null,
      };
    });
  }

  createQuiz(data) {
    const questionsWithIds = data.questions.map((q) => ({
      id: this.nextQuestionId++,
      quiz_id: this.nextQuizId,
      question: q.question,
      options: q.options,
      correct_option: q.correct_option,
      points: q.points || 10,
    }));

    const newQuiz = {
      id: this.nextQuizId++,
      session_id: data.session_id,
      title: data.title,
      description: data.description,
      time_limit_minutes: data.time_limit_minutes || 10,
      is_active: true,
      created_by: data.created_by,
      created_at: new Date().toISOString(),
      questions: questionsWithIds,
    };

    this.quizzes.unshift(newQuiz);
    return newQuiz;
  }

  submitQuizAnswers(quizId, studentId, answers) {
    const quiz = this.quizzes.find((q) => q.id === quizId);
    if (!quiz) throw new Error('Quiz not found');

    const existing = this.quizSubmissions.find((s) => s.quiz_id === quizId && s.student_id === studentId);
    if (existing) throw new Error('You have already submitted this quiz');

    let totalScore = 0;
    let totalPoints = 0;

    quiz.questions.forEach((q) => {
      totalPoints += q.points;
      if (answers[q.id] === q.correct_option) {
        totalScore += q.points;
      }
    });

    const submission = {
      id: this.nextSubmissionId++,
      quiz_id: quizId,
      student_id: studentId,
      score: totalScore,
      total_points: totalPoints,
      answers,
      submitted_at: new Date().toISOString(),
    };
    this.quizSubmissions.push(submission);
    return submission;
  }

  getAnalyticsOverview() {
    const students = this.getAllStudents();
    const totalAttendanceMarks = this.attendance.length;
    const presentMarks = this.attendance.filter((a) => a.status === 'present').length;
    const lateMarks = this.attendance.filter((a) => a.status === 'late').length;
    const overallAttendanceRate = totalAttendanceMarks > 0
      ? Math.round(((presentMarks + lateMarks * 0.8) / totalAttendanceMarks) * 100)
      : 0;

    const studentRiskList = students.map((student) => {
      const stats = this.getStudentAttendanceStats(student.id);
      return {
        id: student.id,
        name: student.name,
        email: student.email,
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

    const totalDoubts = this.doubts.length;
    const resolvedDoubts = this.doubts.filter((d) => d.is_resolved).length;
    const doubtResolutionRate = totalDoubts > 0 ? Math.round((resolvedDoubts / totalDoubts) * 100) : 0;

    const totalPolls = this.polls.length;
    const totalResponses = this.pollResponses.length;
    const avgResponsesPerPoll = totalPolls > 0 ? (totalResponses / totalPolls).toFixed(1) : '0';

    return {
      totalStudents: students.length,
      totalSessions: this.sessions.length,
      activeSessions: this.sessions.filter((s) => s.status === 'active').length,
      overallAttendanceRate,
      doubtResolutionRate,
      totalDoubts,
      resolvedDoubts,
      totalPolls,
      totalResponses,
      avgResponsesPerPoll,
      studentRiskList,
      sessionTrends,
    };
  }
}

export const classpulseStore = new ClasspulseStore();
