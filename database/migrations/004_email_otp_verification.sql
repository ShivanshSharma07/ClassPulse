-- =====================================================================
-- ClassPulse Safe Non-Destructive Migration 004
-- Adds Email OTP Verification, Account Lifecycle Status, Session Token
-- Versioning, and Authorized Faculty Invitation tables.
--
-- IMPORTANT EXISTING ACCOUNT POLICY:
--   - Does NOT delete or truncate any existing user rows.
--   - Does NOT blindly mark all existing accounts as verified.
--   - Existing students remain unverified (`email_verified = 0`,
--     `account_status = 'pending_verification'`) until they verify via OTP
--     or authorized administrative verification.
--   - For legitimate pre-existing institutional faculty accounts, run an
--     explicit, audited administrative verification after reviewing emails
--     (see commented section at the bottom of this script).
-- =====================================================================

USE `classpulse_db`;

-- 1. Add email_verified column to users if missing
SET @col_ev = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email_verified'
);
SET @sql_ev = IF(
  @col_ev = 0,
  'ALTER TABLE `users` ADD COLUMN `email_verified` TINYINT(1) NOT NULL DEFAULT 0 AFTER `roll_no`',
  'SELECT 1'
);
PREPARE stmt_ev FROM @sql_ev;
EXECUTE stmt_ev;
DEALLOCATE PREPARE stmt_ev;

-- 2. Add account_status column to users if missing
SET @col_as = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'account_status'
);
SET @sql_as = IF(
  @col_as = 0,
  'ALTER TABLE `users` ADD COLUMN `account_status` ENUM(''pending_verification'', ''active'', ''disabled'') NOT NULL DEFAULT ''pending_verification'' AFTER `email_verified`',
  'SELECT 1'
);
PREPARE stmt_as FROM @sql_as;
EXECUTE stmt_as;
DEALLOCATE PREPARE stmt_as;

-- 3. Add email_verified_at column to users if missing
SET @col_eva = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email_verified_at'
);
SET @sql_eva = IF(
  @col_eva = 0,
  'ALTER TABLE `users` ADD COLUMN `email_verified_at` TIMESTAMP NULL AFTER `account_status`',
  'SELECT 1'
);
PREPARE stmt_eva FROM @sql_eva;
EXECUTE stmt_eva;
DEALLOCATE PREPARE stmt_eva;

-- 4. Add token_version column to users if missing (enables instant global session revocation on password reset)
SET @col_tv = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'token_version'
);
SET @sql_tv = IF(
  @col_tv = 0,
  'ALTER TABLE `users` ADD COLUMN `token_version` INT NOT NULL DEFAULT 1 AFTER `email_verified_at`',
  'SELECT 1'
);
PREPARE stmt_tv FROM @sql_tv;
EXECUTE stmt_tv;
DEALLOCATE PREPARE stmt_tv;

-- 5. Add index on account_status for fast login & admin filtering
SET @idx_as = (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_status'
);
SET @sql_idx_as = IF(
  @idx_as = 0,
  'ALTER TABLE `users` ADD INDEX `idx_users_status` (`account_status`, `email_verified`)',
  'SELECT 1'
);
PREPARE stmt_idx_as FROM @sql_idx_as;
EXECUTE stmt_idx_as;
DEALLOCATE PREPARE stmt_idx_as;

-- 6. Dedicated Email Verification & Password Reset OTPs table (stores ONLY salted HMAC hashes)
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

-- 7. Single-Use Authorized Faculty Invitations table (stores ONLY HMAC token hashes)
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

-- =====================================================================
-- MANUAL ADMINISTRATIVE MIGRATION STEP FOR EXISTING INSTITUTIONAL FACULTY
-- Inspect existing faculty first:
--   SELECT id, name, email, role, email_verified, account_status FROM users WHERE role = 'teacher';
--
-- After auditing verified institutional faculty emails, activate ONLY confirmed records:
--   UPDATE users
--   SET email_verified = 1, account_status = 'active', email_verified_at = CURRENT_TIMESTAMP
--   WHERE role = 'teacher' AND email IN ('rajesh.sharma@college.edu', 'ananya.iyer@college.edu');
--
-- Students with email_verified = 0 will be prompted to verify via /api/auth/resend-otp + /api/auth/verify-email.
-- =====================================================================
