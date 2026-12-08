-- =====================================================================
-- ClassPulse Complete MySQL 8.0+ Database Schema
-- Database: classpulse_db
-- Engine: InnoDB | Charset: utf8mb4_unicode_ci
-- =====================================================================

CREATE DATABASE IF NOT EXISTS `classpulse_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `classpulse_db`;

-- 1. Users table (Students and Faculty)
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(150) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('student', 'teacher') NOT NULL DEFAULT 'student',
  `department` VARCHAR(150) NOT NULL DEFAULT 'Computer Science & Engineering',
  `roll_no` VARCHAR(50) NULL,
  `email_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `account_status` ENUM('pending_verification', 'active', 'disabled') NOT NULL DEFAULT 'pending_verification',
  `email_verified_at` TIMESTAMP NULL,
  `token_version` INT NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  INDEX `idx_users_role` (`role`),
  INDEX `idx_users_status` (`account_status`, `email_verified`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Sessions table (Classroom Lectures)
CREATE TABLE IF NOT EXISTS `sessions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(150) NOT NULL,
  `course_code` VARCHAR(50) NOT NULL,
  `teacher_id` INT NOT NULL,
  `status` ENUM('scheduled', 'active', 'completed', 'cancelled') NOT NULL DEFAULT 'scheduled',
  `attendance_open` TINYINT(1) NOT NULL DEFAULT 0,
  `scheduled_at` DATETIME NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_sessions_teacher` (`teacher_id`),
  INDEX `idx_sessions_status` (`status`),
  INDEX `idx_sessions_scheduled_at` (`scheduled_at`),
  CONSTRAINT `fk_sessions_teacher`
    FOREIGN KEY (`teacher_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Attendance table (One verified record per student per session)
CREATE TABLE IF NOT EXISTS `attendance` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `session_id` INT NOT NULL,
  `student_id` INT NOT NULL,
  `status` ENUM('present', 'absent', 'late') NOT NULL DEFAULT 'present',
  `marked_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_session_student` (`session_id`, `student_id`),
  INDEX `idx_attendance_session` (`session_id`),
  INDEX `idx_attendance_student` (`student_id`),
  CONSTRAINT `fk_attendance_session`
    FOREIGN KEY (`session_id`) REFERENCES `sessions` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_attendance_student`
    FOREIGN KEY (`student_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Polls table (Interactive classroom concept checks)
CREATE TABLE IF NOT EXISTS `polls` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `session_id` INT NOT NULL,
  `question` VARCHAR(255) NOT NULL,
  `options` JSON NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_by` INT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_polls_session` (`session_id`),
  INDEX `idx_polls_creator` (`created_by`),
  CONSTRAINT `fk_polls_session`
    FOREIGN KEY (`session_id`) REFERENCES `sessions` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_polls_creator`
    FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Poll Responses table (Enforces single vote per student per poll)
CREATE TABLE IF NOT EXISTS `poll_responses` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `poll_id` INT NOT NULL,
  `student_id` INT NOT NULL,
  `response` VARCHAR(255) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_poll_student` (`poll_id`, `student_id`),
  INDEX `idx_poll_responses_poll` (`poll_id`),
  INDEX `idx_poll_responses_student` (`student_id`),
  CONSTRAINT `fk_responses_poll`
    FOREIGN KEY (`poll_id`) REFERENCES `polls` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_responses_student`
    FOREIGN KEY (`student_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Doubts table (Student Q&A moderation board)
CREATE TABLE IF NOT EXISTS `doubts` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `session_id` INT NOT NULL,
  `student_id` INT NOT NULL,
  `question` TEXT NOT NULL,
  `is_resolved` TINYINT(1) NOT NULL DEFAULT 0,
  `answer` TEXT NULL,
  `resolved_at` TIMESTAMP NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_doubts_session` (`session_id`),
  INDEX `idx_doubts_student` (`student_id`),
  INDEX `idx_doubts_resolved` (`is_resolved`),
  CONSTRAINT `fk_doubts_session`
    FOREIGN KEY (`session_id`) REFERENCES `sessions` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_doubts_student`
    FOREIGN KEY (`student_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Quizzes table
CREATE TABLE IF NOT EXISTS `quizzes` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `session_id` INT NOT NULL,
  `title` VARCHAR(150) NOT NULL,
  `description` VARCHAR(255) NULL,
  `time_limit_minutes` INT NOT NULL DEFAULT 10,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_by` INT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_quizzes_session` (`session_id`),
  CONSTRAINT `fk_quizzes_session`
    FOREIGN KEY (`session_id`) REFERENCES `sessions` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_quizzes_creator`
    FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Quiz Questions table
CREATE TABLE IF NOT EXISTS `quiz_questions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `quiz_id` INT NOT NULL,
  `question` TEXT NOT NULL,
  `options` JSON NOT NULL,
  `correct_option` INT NOT NULL,
  `points` INT NOT NULL DEFAULT 10,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_questions_quiz` (`quiz_id`),
  CONSTRAINT `fk_questions_quiz`
    FOREIGN KEY (`quiz_id`) REFERENCES `quizzes` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Quiz Submissions table (Enforces single submission per student per quiz)
CREATE TABLE IF NOT EXISTS `quiz_submissions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `quiz_id` INT NOT NULL,
  `student_id` INT NOT NULL,
  `score` INT NOT NULL DEFAULT 0,
  `total_points` INT NOT NULL DEFAULT 0,
  `answers` JSON NOT NULL,
  `submitted_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_quiz_student` (`quiz_id`, `student_id`),
  INDEX `idx_submissions_quiz` (`quiz_id`),
  INDEX `idx_submissions_student` (`student_id`),
  CONSTRAINT `fk_submissions_quiz`
    FOREIGN KEY (`quiz_id`) REFERENCES `quizzes` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_submissions_student`
    FOREIGN KEY (`student_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Courses table (Academic Courses managed by Faculty)
CREATE TABLE IF NOT EXISTS `courses` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(50) NOT NULL,
  `title` VARCHAR(150) NOT NULL,
  `department` VARCHAR(150) NOT NULL DEFAULT 'Computer Science & Engineering',
  `semester` VARCHAR(50) NOT NULL DEFAULT 'Semester 6',
  `teacher_id` INT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_courses_code` (`code`),
  INDEX `idx_courses_teacher` (`teacher_id`),
  CONSTRAINT `fk_courses_teacher`
    FOREIGN KEY (`teacher_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Course Enrollments table (Many-to-Many Student <-> Course mapping)
CREATE TABLE IF NOT EXISTS `enrollments` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `course_id` INT NOT NULL,
  `student_id` INT NOT NULL,
  `enrolled_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_enrollment_course_student` (`course_id`, `student_id`),
  INDEX `idx_enrollments_course` (`course_id`),
  INDEX `idx_enrollments_student` (`student_id`),
  CONSTRAINT `fk_enrollments_course`
    FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_enrollments_student`
    FOREIGN KEY (`student_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Attendance Audit Logs table (Tracks authorized faculty corrections)
CREATE TABLE IF NOT EXISTS `attendance_audit_logs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `session_id` INT NOT NULL,
  `student_id` INT NOT NULL,
  `previous_status` VARCHAR(20) NOT NULL,
  `new_status` ENUM('present', 'absent', 'late') NOT NULL,
  `changed_by` INT NOT NULL,
  `reason` VARCHAR(255) NULL,
  `changed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_audit_session` (`session_id`),
  INDEX `idx_audit_student` (`student_id`),
  INDEX `idx_audit_changed_by` (`changed_by`),
  CONSTRAINT `fk_audit_session`
    FOREIGN KEY (`session_id`) REFERENCES `sessions` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_audit_student`
    FOREIGN KEY (`student_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_audit_faculty`
    FOREIGN KEY (`changed_by`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. GSS302 Syllabus Mappings table (Links academic modules to live sessions and outcomes)
CREATE TABLE IF NOT EXISTS `syllabus_mappings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `course_code` VARCHAR(50) NOT NULL,
  `module_number` INT NOT NULL,
  `module_title` VARCHAR(150) NOT NULL,
  `unit_name` VARCHAR(150) NOT NULL,
  `topic` VARCHAR(200) NOT NULL,
  `session_id` INT NULL,
  `learning_outcome` VARCHAR(255) NOT NULL,
  `student_activity` VARCHAR(255) NOT NULL,
  `module_route` VARCHAR(100) NOT NULL DEFAULT '/teacher-dashboard.html',
  `is_completed` TINYINT(1) NOT NULL DEFAULT 0,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_syllabus_course` (`course_code`),
  INDEX `idx_syllabus_session` (`session_id`),
  CONSTRAINT `fk_syllabus_session`
    FOREIGN KEY (`session_id`) REFERENCES `sessions` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. Email Verification & Password Reset OTPs table (salted HMAC hashes only)
CREATE TABLE IF NOT EXISTS `email_verification_otps` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `purpose` ENUM('email_verification', 'password_reset') NOT NULL DEFAULT 'email_verification',
  `otp_hash` VARCHAR(255) NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `attempts` INT NOT NULL DEFAULT 0,
  `consumed_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_otp_user_purpose_created` (`user_id`, `purpose`, `created_at`),
  INDEX `idx_otp_expires` (`expires_at`),
  CONSTRAINT `fk_otp_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. Authorized Faculty Invitations table (single-use cryptographic token hashes)
CREATE TABLE IF NOT EXISTS `faculty_invitations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(150) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `department` VARCHAR(150) NOT NULL DEFAULT 'Computer Science & Engineering',
  `roll_no` VARCHAR(50) NULL,
  `token_hash` VARCHAR(255) NOT NULL,
  `invited_by` INT NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `consumed_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_faculty_invite_token_hash` (`token_hash`),
  INDEX `idx_faculty_invite_email` (`email`),
  INDEX `idx_faculty_invite_expires` (`expires_at`),
  CONSTRAINT `fk_faculty_invite_inviter`
    FOREIGN KEY (`invited_by`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

