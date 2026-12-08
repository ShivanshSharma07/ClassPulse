-- =====================================================================
-- ClassPulse Initial Seed Data (MySQL 8.0+)
-- Database: classpulse_db
-- Demo Credentials: All pre-seeded accounts use password: Password@123
-- =====================================================================

USE `classpulse_db`;

-- 1. Seed Users (Verified bcrypt hash for 'Password@123', 10 rounds)
INSERT INTO `users` (`id`, `name`, `email`, `password_hash`, `role`, `department`, `roll_no`) VALUES
(1, 'Dr. Rajesh Sharma', 'rajesh.sharma@college.edu', '$2b$10$hH8Vih5rSG8YeWnCU75q4OJ9r5LQxATWWEbKOnboDKsbIoNLoXtRe', 'teacher', 'Computer Science & Engineering (AI/ML)', 'FAC-CSE-042'),
(2, 'Prof. Ananya Iyer', 'ananya.iyer@college.edu', '$2b$10$hH8Vih5rSG8YeWnCU75q4OJ9r5LQxATWWEbKOnboDKsbIoNLoXtRe', 'teacher', 'Computer Science & Engineering', 'FAC-CSE-019'),
(3, 'Priya Patel', 'priya.patel@student.edu', '$2b$10$hH8Vih5rSG8YeWnCU75q4OJ9r5LQxATWWEbKOnboDKsbIoNLoXtRe', 'student', 'CSE (AI/ML)', '21BCSE104'),
(4, 'Rahul Verma', 'rahul.verma@student.edu', '$2b$10$hH8Vih5rSG8YeWnCU75q4OJ9r5LQxATWWEbKOnboDKsbIoNLoXtRe', 'student', 'CSE (AI/ML)', '21BCSE142'),
(5, 'Aarav Mehta', 'aarav.mehta@student.edu', '$2b$10$hH8Vih5rSG8YeWnCU75q4OJ9r5LQxATWWEbKOnboDKsbIoNLoXtRe', 'student', 'CSE (Core)', '21BCSE088'),
(6, 'Sneha Roy', 'sneha.roy@student.edu', '$2b$10$hH8Vih5rSG8YeWnCU75q4OJ9r5LQxATWWEbKOnboDKsbIoNLoXtRe', 'student', 'CSE (Core)', '21BCSE211'),
(7, 'Vikram Malhotra', 'vikram.m@student.edu', '$2b$10$hH8Vih5rSG8YeWnCU75q4OJ9r5LQxATWWEbKOnboDKsbIoNLoXtRe', 'student', 'Information Tech', '21BCSE179')
ON DUPLICATE KEY UPDATE
  `name` = VALUES(`name`),
  `password_hash` = VALUES(`password_hash`),
  `department` = VALUES(`department`),
  `roll_no` = VALUES(`roll_no`);

-- 2. Seed Sessions
INSERT INTO `sessions` (`id`, `title`, `course_code`, `teacher_id`, `status`, `attendance_open`, `scheduled_at`) VALUES
(1, 'Deep Learning: Transformers, Multi-Head Attention & Positional Encoding', 'CS402-AI', 1, 'active', 1, NOW()),
(2, 'Database Systems: B-Tree Indexing & Buffer Pool Architecture', 'CS301-DB', 1, 'completed', 0, DATE_SUB(NOW(), INTERVAL 2 DAY)),
(3, 'Reinforcement Learning: Deep Q-Networks and Policy Gradients', 'CS402-AI', 1, 'scheduled', 0, DATE_ADD(NOW(), INTERVAL 1 DAY)),
(4, 'Distributed Systems: Raft Consensus & Byzantine Fault Tolerance', 'CS405-DS', 2, 'active', 1, NOW())
ON DUPLICATE KEY UPDATE
  `title` = VALUES(`title`),
  `status` = VALUES(`status`),
  `attendance_open` = VALUES(`attendance_open`);

-- 3. Seed Attendance
INSERT INTO `attendance` (`session_id`, `student_id`, `status`) VALUES
(1, 3, 'present'),
(1, 4, 'present'),
(1, 5, 'late'),
(1, 6, 'absent'),
(2, 3, 'present'),
(2, 4, 'present'),
(2, 5, 'present'),
(2, 6, 'late'),
(2, 7, 'present'),
(4, 3, 'present'),
(4, 4, 'present')
ON DUPLICATE KEY UPDATE
  `status` = VALUES(`status`);

-- 4. Seed Polls
INSERT INTO `polls` (`id`, `session_id`, `question`, `options`, `is_active`, `created_by`) VALUES
(1, 1, 'Which component provides translation invariance in Convolutional Neural Networks?', '["Max Pooling layers", "Fully connected dense layers", "Batch Normalization layers", "Softmax output activation"]', 1, 1),
(2, 1, 'What is the primary computational bottleneck in standard vanilla Self-Attention?', '["O(n^2) time & memory complexity with sequence length n", "Matrix inversion of weight parameters", "Too many hidden layers in the feedforward network", "Gradient explosion in softmax denominator"]', 1, 1),
(3, 2, 'Which index structure provides worst-case O(log N) lookups, insertions, and range scans?', '["B+ Tree Index", "Hash Index", "Inverted Index", "Bitmap Index"]', 0, 1)
ON DUPLICATE KEY UPDATE
  `question` = VALUES(`question`),
  `options` = VALUES(`options`),
  `is_active` = VALUES(`is_active`);

-- 5. Seed Poll Responses
INSERT INTO `poll_responses` (`poll_id`, `student_id`, `response`) VALUES
(1, 3, 'Max Pooling layers'),
(1, 4, 'Max Pooling layers'),
(1, 5, 'Batch Normalization layers'),
(2, 3, 'O(n^2) time & memory complexity with sequence length n'),
(3, 3, 'B+ Tree Index'),
(3, 4, 'B+ Tree Index'),
(3, 5, 'Hash Index')
ON DUPLICATE KEY UPDATE
  `response` = VALUES(`response`);

-- 6. Seed Doubts
INSERT INTO `doubts` (`id`, `session_id`, `student_id`, `question`, `is_resolved`, `answer`, `resolved_at`) VALUES
(1, 1, 3, 'Why do we specifically use sinusoids of different frequencies for positional encoding in Transformer architectures?', 1, 'Sinusoids allow the model to easily learn relative positions because for any fixed offset k, PE(pos+k) can be represented as a linear function of PE(pos).', NOW()),
(2, 1, 4, 'In Scaled Dot-Product Attention, what happens if we do not divide Q*K^T by sqrt(d_k)?', 0, NULL, NULL),
(3, 2, 5, 'How does the B+ Tree differ from a standard B-Tree in terms of range scan efficiency?', 1, 'In B+ Trees, all data records are stored in the leaf nodes, which are linked together in a doubly linked list. Range scans only require traversing leaves rather than traversing tree branches.', DATE_SUB(NOW(), INTERVAL 1 DAY))
ON DUPLICATE KEY UPDATE
  `question` = VALUES(`question`),
  `is_resolved` = VALUES(`is_resolved`),
  `answer` = VALUES(`answer`);

-- 7. Seed Quizzes, Questions, and Submissions
INSERT INTO `quizzes` (`id`, `session_id`, `title`, `description`, `time_limit_minutes`, `is_active`, `created_by`) VALUES
(1, 1, 'Transformers & Attention Mechanisms Quick Check', 'Verify your understanding of Query, Key, Value vectors and multi-head attention.', 10, 1, 1)
ON DUPLICATE KEY UPDATE
  `title` = VALUES(`title`);

INSERT INTO `quiz_questions` (`id`, `quiz_id`, `question`, `options`, `correct_option`, `points`) VALUES
(1, 1, 'What is the role of the Value matrix (V) in Self-Attention?', '["It represents the actual content/information to be weighted and aggregated", "It specifies the query target that determines relevance", "It normalizes the key representations", "It prevents vanishing gradients across time steps"]', 0, 10),
(2, 1, 'Which mechanism enables Multi-Head Attention to attend to information at different representation subspaces?', '["Projecting Q, K, and V multiple times with independent learned linear projections", "Stacking recurrent LSTM cells in parallel", "Using separate dropout masks for each layer", "Applying different activation functions per head"]', 0, 10)
ON DUPLICATE KEY UPDATE
  `question` = VALUES(`question`),
  `options` = VALUES(`options`);

INSERT INTO `quiz_submissions` (`id`, `quiz_id`, `student_id`, `score`, `total_points`, `answers`) VALUES
(1, 1, 3, 20, 20, '{"1": 0, "2": 0}')
ON DUPLICATE KEY UPDATE
  `score` = VALUES(`score`),
  `total_points` = VALUES(`total_points`);

-- 8. Seed Courses
INSERT INTO `courses` (`id`, `code`, `title`, `department`, `semester`, `teacher_id`) VALUES
(1, 'CS402-AI', 'Artificial Intelligence & Deep Learning', 'Computer Science & Engineering (AI/ML)', 'Semester 6', 1),
(2, 'CS301-DB', 'Relational Database Management Systems', 'Computer Science & Engineering', 'Semester 6', 1),
(3, 'CS405-DS', 'Distributed Systems & Consensus', 'Computer Science & Engineering', 'Semester 6', 2),
(4, 'GSS302', 'Web Development Fundamentals (ClassPulse Practicum)', 'Computer Science & Engineering', 'Semester 6', 1)
ON DUPLICATE KEY UPDATE
  `title` = VALUES(`title`),
  `department` = VALUES(`department`),
  `semester` = VALUES(`semester`);

-- 9. Seed Course Enrollments
INSERT INTO `enrollments` (`course_id`, `student_id`) VALUES
(1, 3), (1, 4), (1, 5), (1, 6), (1, 7),
(2, 3), (2, 4), (2, 5), (2, 6), (2, 7),
(3, 3), (3, 4), (3, 5),
(4, 3), (4, 4), (4, 5), (4, 6), (4, 7)
ON DUPLICATE KEY UPDATE
  `course_id` = VALUES(`course_id`);

-- 10. Seed Attendance Audit Logs
INSERT INTO `attendance_audit_logs` (`id`, `session_id`, `student_id`, `previous_status`, `new_status`, `changed_by`, `reason`) VALUES
(1, 1, 5, 'absent', 'late', 1, 'Verified late arrival during attendance reconciliation')
ON DUPLICATE KEY UPDATE
  `new_status` = VALUES(`new_status`);

-- 11. Seed GSS302 Syllabus Mappings (Preserves exact 3 project modules)
INSERT INTO `syllabus_mappings` (`id`, `course_code`, `module_number`, `module_title`, `unit_name`, `topic`, `session_id`, `learning_outcome`, `student_activity`, `module_route`, `is_completed`) VALUES
(1, 'GSS302', 1, 'Semantic Document Architecture', 'Module 1 · Structure & Accessibility', 'Accessible HTML5 landmarks, tabular rosters, and validated academic forms', 2, 'Build accessible multi-page academic portals using semantic HTML5 elements and ARIA labels.', 'Complete student enrollment form, update profile, and review chronological attendance logs.', '/attendance.html', 1),
(2, 'GSS302', 2, 'Responsive Layouts & Visual Hierarchy', 'Module 2 · Adaptive Interface Systems', 'CSS3 Grid, Flexbox, responsive breakpoints, and tabular data alignment', 1, 'Design adaptive desktop, tablet, and mobile interfaces with consistent visual hierarchy.', 'Navigate responsive Faculty and Student portals across lecture hall and mobile viewports.', '/student-dashboard.html', 1),
(3, 'GSS302', 3, 'Dynamic Engagement & Data Insights', 'Module 3 · Interactive Workflows', 'REST APIs, Socket.IO real-time polls, Q&A moderation, and 75% analytics', 1, 'Integrate authenticated REST & Socket.IO workflows for live polls, academic Q&A, and database-driven analytics.', 'Vote in active lecture polls, submit academic doubts, and track 75% attendance eligibility.', '/polls.html', 0)
ON DUPLICATE KEY UPDATE
  `module_title` = VALUES(`module_title`),
  `learning_outcome` = VALUES(`learning_outcome`),
  `student_activity` = VALUES(`student_activity`),
  `is_completed` = VALUES(`is_completed`);

