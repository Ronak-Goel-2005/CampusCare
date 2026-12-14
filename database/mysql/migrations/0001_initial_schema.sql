-- CampusCare MySQL 8.0+ Schema Migration (0001_initial_schema.sql)
-- Replaces PostgreSQL/Supabase schema with normalized MySQL 8.0+ relational schema.
-- All demo schemes, policies, users, amounts and decisions are fictional.

CREATE DATABASE IF NOT EXISTS campuscare
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE campuscare;

CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('student', 'finance_officer', 'admin') NOT NULL DEFAULT 'student',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  INDEX idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  token_hash VARCHAR(128) NOT NULL UNIQUE,
  expires_at DATETIME(6) NOT NULL,
  used_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_prt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_prt_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS profiles (
  id CHAR(36) PRIMARY KEY,
  full_name VARCHAR(200) NOT NULL,
  student_id VARCHAR(64) NULL,
  phone VARCHAR(32) NULL,
  college VARCHAR(200) NULL,
  degree VARCHAR(120) NULL,
  branch VARCHAR(120) NULL,
  academic_year VARCHAR(32) NULL,
  current_semester INT NULL,
  enrolled BOOLEAN NOT NULL DEFAULT TRUE,
  annual_family_income INT NULL,
  outstanding_fees INT NULL,
  already_received_benefit BOOLEAN NOT NULL DEFAULT FALSE,
  role ENUM('student', 'finance_officer', 'admin') NOT NULL DEFAULT 'student',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_profiles_user FOREIGN KEY (id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_semester_positive CHECK (current_semester IS NULL OR (current_semester >= 1 AND current_semester <= 12)),
  CONSTRAINT chk_income_non_negative CHECK (annual_family_income IS NULL OR annual_family_income >= 0),
  CONSTRAINT chk_fees_non_negative CHECK (outstanding_fees IS NULL OR outstanding_fees >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS services (
  id CHAR(36) PRIMARY KEY,
  slug VARCHAR(120) NOT NULL UNIQUE,
  name VARCHAR(200) NOT NULL,
  short_summary VARCHAR(400) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(80) NOT NULL DEFAULT 'financial_welfare',
  processing_time VARCHAR(120) NOT NULL DEFAULT '5-7 working days (fictional demo)',
  deadline_date DATE NULL,
  max_amount_inr INT NULL,
  required_documents_json JSON NOT NULL,
  declaration_text TEXT NOT NULL,
  is_fictional BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  INDEX idx_services_active_category (is_active, category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS service_fields (
  id CHAR(36) PRIMARY KEY,
  service_id CHAR(36) NOT NULL,
  field_key VARCHAR(80) NOT NULL,
  label VARCHAR(200) NOT NULL,
  field_type VARCHAR(40) NOT NULL DEFAULT 'text',
  required BOOLEAN NOT NULL DEFAULT TRUE,
  options_json JSON NULL,
  help_text VARCHAR(400) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_sf_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE,
  UNIQUE KEY uq_service_field (service_id, field_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eligibility_rule_sets (
  id CHAR(36) PRIMARY KEY,
  service_id CHAR(36) NOT NULL,
  version INT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT FALSE,
  notes VARCHAR(400) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_ers_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE,
  UNIQUE KEY uq_service_ruleset_version (service_id, version),
  INDEX idx_ers_active (service_id, active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eligibility_rules (
  id CHAR(36) PRIMARY KEY,
  rule_set_id CHAR(36) NOT NULL,
  rule_key VARCHAR(80) NOT NULL,
  field_key VARCHAR(80) NOT NULL,
  operator VARCHAR(32) NOT NULL,
  expected_value_json JSON NOT NULL,
  pass_message VARCHAR(300) NOT NULL,
  failure_message VARCHAR(300) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_er_ruleset FOREIGN KEY (rule_set_id) REFERENCES eligibility_rule_sets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eligibility_checks (
  id CHAR(36) PRIMARY KEY,
  student_id CHAR(36) NOT NULL,
  service_id CHAR(36) NOT NULL,
  rule_set_id CHAR(36) NOT NULL,
  rule_set_version INT NOT NULL,
  input_snapshot_json JSON NOT NULL,
  eligible BOOLEAN NOT NULL,
  passed_conditions_json JSON NOT NULL,
  failed_conditions_json JSON NOT NULL,
  result_message VARCHAR(400) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_ec_student FOREIGN KEY (student_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_ec_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE,
  CONSTRAINT fk_ec_ruleset FOREIGN KEY (rule_set_id) REFERENCES eligibility_rule_sets(id),
  INDEX idx_ec_student_service (student_id, service_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS applications (
  id CHAR(36) PRIMARY KEY,
  reference_number VARCHAR(64) NOT NULL UNIQUE,
  student_id CHAR(36) NOT NULL,
  service_id CHAR(36) NOT NULL,
  status ENUM('draft','submitted','under_review','needs_information','resubmitted','approved','rejected','withdrawn') NOT NULL DEFAULT 'draft',
  form_data_json JSON NOT NULL,
  declaration_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  declaration_accepted_at DATETIME(6) NULL,
  eligibility_check_id CHAR(36) NULL,
  eligibility_passed BOOLEAN NULL,
  submitted_at DATETIME(6) NULL,
  decided_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_app_student FOREIGN KEY (student_id) REFERENCES profiles(id),
  CONSTRAINT fk_app_service FOREIGN KEY (service_id) REFERENCES services(id),
  CONSTRAINT fk_app_elig FOREIGN KEY (eligibility_check_id) REFERENCES eligibility_checks(id) ON DELETE SET NULL,
  INDEX idx_app_student_status (student_id, status),
  INDEX idx_app_status_submitted (status, submitted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS application_documents (
  id CHAR(36) PRIMARY KEY,
  application_id CHAR(36) NOT NULL,
  document_type VARCHAR(80) NOT NULL DEFAULT 'supporting_document',
  storage_path VARCHAR(500) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  size_bytes BIGINT NOT NULL,
  is_replaced BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_by CHAR(36) NOT NULL,
  uploaded_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_doc_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_doc_uploader FOREIGN KEY (uploaded_by) REFERENCES profiles(id),
  INDEX idx_doc_app (application_id, is_replaced)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS review_actions (
  id CHAR(36) PRIMARY KEY,
  application_id CHAR(36) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  from_status VARCHAR(40) NULL,
  to_status VARCHAR(40) NOT NULL,
  action VARCHAR(80) NOT NULL,
  note TEXT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_ra_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_ra_actor FOREIGN KEY (actor_id) REFERENCES profiles(id),
  INDEX idx_ra_app (application_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS information_requests (
  id CHAR(36) PRIMARY KEY,
  application_id CHAR(36) NOT NULL,
  requested_by CHAR(36) NOT NULL,
  reason TEXT NOT NULL,
  requested_items_json JSON NOT NULL,
  status ENUM('open','resolved') NOT NULL DEFAULT 'open',
  student_response_note TEXT NULL,
  resolved_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_ir_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_ir_actor FOREIGN KEY (requested_by) REFERENCES profiles(id),
  INDEX idx_ir_app_status (application_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  event_key VARCHAR(160) NULL,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  link_url VARCHAR(300) NULL,
  read_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  UNIQUE KEY uq_notif_user_event (user_id, event_key),
  INDEX idx_notif_user_read (user_id, read_at, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS policy_documents (
  id CHAR(36) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  source_name VARCHAR(255) NOT NULL,
  version_label VARCHAR(80) NOT NULL,
  raw_text LONGTEXT NOT NULL,
  approved BOOLEAN NOT NULL DEFAULT FALSE,
  approved_by CHAR(36) NULL,
  is_fictional BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_pd_approver FOREIGN KEY (approved_by) REFERENCES profiles(id) ON DELETE SET NULL,
  INDEX idx_pd_approved (approved)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS policy_chunks (
  id CHAR(36) PRIMARY KEY,
  policy_document_id CHAR(36) NOT NULL,
  chunk_index INT NOT NULL DEFAULT 0,
  chunk_text TEXT NOT NULL,
  embedding_json JSON NULL,
  metadata_json JSON NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_pc_doc FOREIGN KEY (policy_document_id) REFERENCES policy_documents(id) ON DELETE CASCADE,
  INDEX idx_pc_doc (policy_document_id, chunk_index)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_sessions (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  title VARCHAR(200) NOT NULL DEFAULT 'Policy Assistance Session',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_cs_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_messages (
  id CHAR(36) PRIMARY KEY,
  session_id CHAR(36) NOT NULL,
  sender ENUM('user','assistant') NOT NULL,
  content TEXT NOT NULL,
  citations_json JSON NOT NULL,
  abstained BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_cm_session FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE,
  INDEX idx_cm_session (session_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_events (
  id CHAR(36) PRIMARY KEY,
  actor_id CHAR(36) NULL,
  event_type VARCHAR(120) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id CHAR(36) NULL,
  metadata_json JSON NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_ae_actor FOREIGN KEY (actor_id) REFERENCES profiles(id) ON DELETE SET NULL,
  INDEX idx_ae_created (created_at),
  INDEX idx_ae_entity (entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feedback (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NULL,
  application_id CHAR(36) NULL,
  rating INT NOT NULL,
  comment TEXT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_fb_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT fk_fb_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE SET NULL,
  CONSTRAINT chk_rating_range CHECK (rating >= 1 AND rating <= 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
