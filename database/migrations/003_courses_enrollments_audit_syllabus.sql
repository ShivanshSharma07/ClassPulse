-- =====================================================================
-- Migration 003: Non-Destructive Addition of Courses, Enrollments,
-- Attendance Window, Attendance Audit Logs, and GSS302 Syllabus Mappings
-- Safe to run on existing MySQL 8.0+ classpulse_db databases without data loss.
-- =====================================================================

USE `classpulse_db`;

-- Add attendance_open flag to sessions if missing
SET @col_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'sessions'
    AND COLUMN_NAME = 'attendance_open'
);
SET @sql_stmt := IF(
  @col_exists = 0,
  'ALTER TABLE `sessions` ADD COLUMN `attendance_open` TINYINT(1) NOT NULL DEFAULT 0 AFTER `status`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_stmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Courses table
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

-- Enrollments table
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

-- Attendance Audit Logs table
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

-- GSS302 Syllabus Mappings table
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
