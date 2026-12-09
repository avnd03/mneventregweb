CREATE DATABASE IF NOT EXISTS bharathanatyam_event
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE bharathanatyam_event;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'coordinator') NOT NULL DEFAULT 'coordinator',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS settings (
  id INT PRIMARY KEY DEFAULT 1,
  event_name VARCHAR(200) NOT NULL DEFAULT 'Natya Kala Utsav - Bharathanatyam Dance Event',
  recaptcha_enabled TINYINT(1) NOT NULL DEFAULT 0,
  recaptcha_site_key VARCHAR(255) NOT NULL DEFAULT '',
  recaptcha_secret_key VARCHAR(255) NOT NULL DEFAULT '',
  smtp_enabled TINYINT(1) NOT NULL DEFAULT 0,
  smtp_host VARCHAR(255) NOT NULL DEFAULT '',
  smtp_port INT NOT NULL DEFAULT 587,
  smtp_secure TINYINT(1) NOT NULL DEFAULT 0,
  smtp_user VARCHAR(255) NOT NULL DEFAULT '',
  smtp_pass VARCHAR(255) NOT NULL DEFAULT '',
  smtp_from_name VARCHAR(150) NOT NULL DEFAULT 'Natya Kala Utsav',
  smtp_from_email VARCHAR(200) NOT NULL DEFAULT '',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS registrations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  registration_code VARCHAR(32) NOT NULL UNIQUE,
  -- Section 1: Personal Details
  name VARCHAR(160) NOT NULL,
  guru_name VARCHAR(160) NOT NULL,
  institution_name VARCHAR(200) NOT NULL,
  performing_art ENUM('Bharathanatyam', 'Mohiniyattam', 'Kathak') NOT NULL,
  category ENUM('Solo', 'Duet', 'Group') NOT NULL,
  years_of_experience INT NOT NULL DEFAULT 0,
  photo_path VARCHAR(500) NULL,
  photo_original_name VARCHAR(255) NULL,
  -- Section 2: Solo self toggle
  is_self TINYINT(1) NOT NULL DEFAULT 1,
  -- Section 3: Communication Details
  address_line_1 VARCHAR(255) NOT NULL,
  address_line_2 VARCHAR(255) NULL,
  city VARCHAR(120) NOT NULL,
  state VARCHAR(120) NOT NULL,
  country VARCHAR(120) NOT NULL DEFAULT 'India',
  post_code VARCHAR(30) NOT NULL,
  email VARCHAR(160) NOT NULL,
  phone VARCHAR(40) NULL,
  mobile VARCHAR(40) NOT NULL,
  whatsapp VARCHAR(40) NULL,
  -- Section 4: Academic Details
  titles_awards TEXT NULL,
  notable_performances TEXT NULL,
  video_links TEXT NULL,
  -- Section 5: Special Requests
  accommodation_required ENUM('Yes', 'No') NOT NULL DEFAULT 'No',
  accommodation_from_date VARCHAR(20) NULL,
  accommodation_from_time VARCHAR(20) NULL,
  accommodation_to_date VARCHAR(20) NULL,
  accommodation_to_time VARCHAR(20) NULL,
  pickup_drop_required ENUM('Yes', 'No') NOT NULL DEFAULT 'No',
  message TEXT NULL,
  -- Section 7: Declaration
  declaration_accepted TINYINT(1) NOT NULL DEFAULT 1,
  terms_accepted TINYINT(1) NOT NULL DEFAULT 1,
  -- Admin workflow status
  status ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS participants (
  id INT AUTO_INCREMENT PRIMARY KEY,
  registration_id INT NOT NULL,
  serial_no INT NOT NULL,
  name VARCHAR(160) NOT NULL,
  age INT NOT NULL,
  gender ENUM('Male', 'Female') NOT NULL,
  CONSTRAINT fk_participants_registration
    FOREIGN KEY (registration_id) REFERENCES registrations(id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS attachments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  registration_id INT NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NULL,
  file_size BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_attachments_registration
    FOREIGN KEY (registration_id) REFERENCES registrations(id)
    ON DELETE CASCADE
);
