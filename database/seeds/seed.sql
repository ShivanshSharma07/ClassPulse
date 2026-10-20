-- =====================================================================
-- ClassPulse Database Initial Seed Data
-- Database: classpulse_db
-- Passwords: All demo accounts use password: Password@123
-- =====================================================================

USE `classpulse_db`;

-- Seed Users
-- Password hash for 'Password@123' generated with bcrypt (10 rounds):
-- $2a$10$xrqmGjD43g1uVzM4V2Zz2OFVz8kUqR3s6bXwY2B6nIq3lIekBcm4O
INSERT INTO `users` (`id`, `name`, `email`, `password_hash`, `role`) VALUES
(1, 'Dr. Rajesh Sharma', 'rajesh.sharma@college.edu', '$2a$10$xrqmGjD43g1uVzM4V2Zz2OFVz8kUqR3s6bXwY2B6nIq3lIekBcm4O', 'teacher'),
(2, 'Prof. Ananya Iyer', 'ananya.iyer@college.edu', '$2a$10$xrqmGjD43g1uVzM4V2Zz2OFVz8kUqR3s6bXwY2B6nIq3lIekBcm4O', 'teacher'),
(3, 'Priya Patel', 'priya.patel@student.edu', '$2a$10$xrqmGjD43g1uVzM4V2Zz2OFVz8kUqR3s6bXwY2B6nIq3lIekBcm4O', 'student'),
(4, 'Rahul Verma', 'rahul.verma@student.edu', '$2a$10$xrqmGjD43g1uVzM4V2Zz2OFVz8kUqR3s6bXwY2B6nIq3lIekBcm4O', 'student'),
(5, 'Aarav Mehta', 'aarav.mehta@student.edu', '$2a$10$xrqmGjD43g1uVzM4V2Zz2OFVz8kUqR3s6bXwY2B6nIq3lIekBcm4O', 'student'),
(6, 'Sneha Roy', 'sneha.roy@student.edu', '$2a$10$xrqmGjD43g1uVzM4V2Zz2OFVz8kUqR3s6bXwY2B6nIq3lIekBcm4O', 'student'),
(7, 'Vikram Malhotra', 'vikram.m@student.edu', '$2a$10$xrqmGjD43g1uVzM4V2Zz2OFVz8kUqR3s6bXwY2B6nIq3lIekBcm4O', 'student')
ON DUPLICATE KEY UPDATE `name`=VALUES(`name`);

-- Seed Sessions
INSERT INTO `sessions` (`id`, `title`, `course_code`, `teacher_id`, `status`, `scheduled_at`) VALUES
(1, 'Deep Learning Architectures: Transformers & Attention', 'CS402-AI', 1, 'active', NOW()),
(2, 'Database Indexing & Query Optimization (B-Trees)', 'CS301-DB', 1, 'completed', DATE_SUB(NOW(), INTERVAL 2 DAY)),
(3, 'Reinforcement Learning: Policy Gradients & Q-Learning', 'CS402-AI', 1, 'scheduled', DATE_ADD(NOW(), INTERVAL 1 DAY)),
(4, 'Distributed Systems & Consensus Protocols (Raft)', 'CS405-DS', 2, 'active', NOW())
ON DUPLICATE KEY UPDATE `title`=VALUES(`title`);

-- Seed Attendance
INSERT INTO `attendance` (`session_id`, `student_id`, `status`) VALUES
(1, 3, 'present'),
(1, 4, 'present'),
(1, 5, 'late'),
(1, 6, 'absent'),
(2, 3, 'present'),
(2, 4, 'present'),
(2, 5, 'present'),
(2, 6, 'late'),
(2, 7, 'present')
ON DUPLICATE KEY UPDATE `status`=VALUES(`status`);

-- Seed Polls
INSERT INTO `polls` (`id`, `session_id`, `question`, `options`, `is_active`, `created_by`) VALUES
(1, 1, 'Which component provides translation invariance in Convolutional Neural Networks?', '["Pooling layers", "Fully connected layers", "Batch normalization", "Softmax activation"]', 1, 1),
(2, 2, 'Which index type is best for equality queries on high-cardinality keys?', '["B-Tree Index", "Hash Index", "Bitmap Index", "Full-Text Index"]', 0, 1)
ON DUPLICATE KEY UPDATE `question`=VALUES(`question`);

-- Seed Poll Responses
INSERT INTO `poll_responses` (`poll_id`, `student_id`, `response`) VALUES
(1, 3, 'Pooling layers'),
(1, 4, 'Pooling layers'),
(1, 5, 'Batch normalization'),
(2, 3, 'Hash Index'),
(2, 4, 'Hash Index'),
(2, 5, 'B-Tree Index')
ON DUPLICATE KEY UPDATE `response`=VALUES(`response`);

-- Seed Doubts
INSERT INTO `doubts` (`id`, `session_id`, `student_id`, `question`, `is_resolved`, `answer`, `resolved_at`) VALUES
(1, 1, 3, 'Could you explain why Self-Attention has O(n^2) computational complexity with respect to sequence length?', 1, 'Because each token computes a dot-product attention score with every other token in the sequence of length n, forming an n x n attention matrix.', NOW()),
(2, 1, 4, 'What is the mathematical rationale behind scaling by sqrt(d_k) in Scaled Dot-Product Attention?', 0, NULL, NULL),
(3, 2, 5, 'When does a composite index fail to be utilized in a WHERE clause?', 1, 'When the leftmost prefix rule is violated (e.g. querying on column B without specifying column A in an index (A, B)).', DATE_SUB(NOW(), INTERVAL 1 DAY))
ON DUPLICATE KEY UPDATE `question`=VALUES(`question`);
