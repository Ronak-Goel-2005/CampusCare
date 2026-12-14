ALTER TABLE users
  MODIFY role ENUM('student', 'finance_officer', 'admin', 'welfare_coordinator') NOT NULL DEFAULT 'student';

ALTER TABLE profiles
  MODIFY role ENUM('student', 'finance_officer', 'admin', 'welfare_coordinator') NOT NULL DEFAULT 'student';

CREATE TABLE IF NOT EXISTS support_requests (
  id VARCHAR(36) PRIMARY KEY,
  student_id CHAR(36) NOT NULL,
  service_slug VARCHAR(80) NOT NULL,
  active_service_slug VARCHAR(80) NULL,
  contact_window VARCHAR(16) NOT NULL,
  status VARCHAR(16) NOT NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_support_request_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_support_active_service (student_id, active_service_slug),
  INDEX ix_support_requests_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
