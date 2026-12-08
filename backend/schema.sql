CREATE DATABASE IF NOT EXISTS event_portal CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE event_portal;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    college VARCHAR(200) DEFAULT '',
    department VARCHAR(150) DEFAULT '',
    year VARCHAR(50) DEFAULT '',
    contact VARCHAR(30) DEFAULT '',
    profile_logo VARCHAR(500) DEFAULT '',
    notify_reminders BOOLEAN DEFAULT TRUE,
    notify_updates BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS password_resets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(150) NOT NULL,
    otp_code VARCHAR(10) NOT NULL,
    expires_at DATETIME NOT NULL,
    used BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    organizer_id INT NOT NULL,
    name VARCHAR(200) NOT NULL,
    poster_url VARCHAR(500) DEFAULT '',
    description TEXT NOT NULL,
    rules TEXT NOT NULL,
    category ENUM('Technology', 'Education', 'Sports', 'Business', 'ECA') NOT NULL,
    participation_mode ENUM('individual', 'team') NOT NULL DEFAULT 'individual',
    sub_events VARCHAR(500) DEFAULT '',
    reg_start_date DATE NOT NULL,
    reg_end_date DATE NOT NULL,
    event_date DATE NOT NULL,
    scanner_url VARCHAR(500) DEFAULT '',
    upi_id VARCHAR(120) DEFAULT '',
    fee DECIMAL(10, 2) DEFAULT 0.00,
    status ENUM('active', 'postponed', 'cancelled') NOT NULL DEFAULT 'active',
    status_note VARCHAR(500) DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (organizer_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS registrations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    event_id INT NOT NULL,
    user_id INT NOT NULL,
    name VARCHAR(150) NOT NULL,
    department VARCHAR(150) NOT NULL,
    year VARCHAR(50) NOT NULL,
    participating_events TEXT NOT NULL,
    email VARCHAR(150) NOT NULL,
    contact VARCHAR(30) NOT NULL,
    college_name VARCHAR(200) NOT NULL,
    is_team BOOLEAN DEFAULT FALSE,
    team_name VARCHAR(150) DEFAULT '',
    team_members_json TEXT,
    payment_status ENUM('pending', 'submitted', 'verified', 'not_required') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    registration_id INT NOT NULL,
    event_id INT NOT NULL,
    user_id INT NOT NULL,
    amount DECIMAL(10, 2) DEFAULT 0.00,
    transaction_ref VARCHAR(150) DEFAULT '',
    proof_url VARCHAR(500) DEFAULT '',
    status ENUM('pending', 'submitted', 'verified', 'rejected') DEFAULT 'pending',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE CASCADE,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS certificates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    certificate_code VARCHAR(80) NOT NULL UNIQUE,
    event_id INT NOT NULL,
    registration_id INT NOT NULL,
    user_id INT NOT NULL,
    organizer_id INT NOT NULL,
    recipient_name VARCHAR(150) NOT NULL,
    college_name VARCHAR(200) DEFAULT '',
    department VARCHAR(150) DEFAULT '',
    award_type ENUM('Participant', '1st Prize Winner', '2nd Prize Winner', '3rd Prize Winner', 'Special Mention') NOT NULL DEFAULT 'Participant',
    remarks VARCHAR(300) DEFAULT '',
    issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (organizer_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    event_id INT NULL,
    type ENUM('postponed', 'cancelled', 'reminder_2d', 'reminder_1d', 'certificate', 'payment', 'general') NOT NULL DEFAULT 'general',
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    unique_key VARCHAR(150) NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);
