-- Daftar — the whole database, in one file. There are no migrations: edit this file, then
-- `php bin/console db:install --fresh` (drops every table). The first request on an empty database builds it too.
-- Portable placeholders (MySQL / SQLite): {ID} {TEXT} {INT} {NOW} {ENGINE}. Foreign keys are INT UNSIGNED to match {ID}.
-- Synced rows: (id, user_id) is the key; client_ts = when the user edited it (ms), updated_ms = when the server stored it (ms).
-- Accounts come from MS: the MS id, the plan key and the MS session. username is a handle derived from the MS id;
-- email / password_hash are kept empty (sign-in happens at MS).
CREATE TABLE users (id {ID}, ms_uid VARCHAR(80) NOT NULL UNIQUE, username VARCHAR(50) NOT NULL UNIQUE, name VARCHAR(100) NOT NULL DEFAULT '',
    email VARCHAR(100) NOT NULL DEFAULT '', password_hash VARCHAR(255) NOT NULL, role VARCHAR(20) NOT NULL DEFAULT 'user',
    plan VARCHAR(40) NOT NULL DEFAULT 'user', ms_refresh VARCHAR(128) NULL, ms_checked_at BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NULL {NOW}){ENGINE};

CREATE TABLE projects (id VARCHAR(64) NOT NULL, user_id INT UNSIGNED NOT NULL, name VARCHAR(255) NOT NULL DEFAULT '',
    cid VARCHAR(64) NOT NULL DEFAULT '', phase {INT} NOT NULL DEFAULT 0, due VARCHAR(20) NOT NULL DEFAULT '', shared {INT} NOT NULL DEFAULT 0,
    client_ts BIGINT NOT NULL DEFAULT 0, updated_ms BIGINT NOT NULL DEFAULT 0, is_deleted {INT} NOT NULL DEFAULT 0,
    PRIMARY KEY (id, user_id), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};
CREATE INDEX idx_projects_user ON projects (user_id, updated_ms);

CREATE TABLE items (id VARCHAR(64) NOT NULL, user_id INT UNSIGNED NOT NULL, title VARCHAR(255) NOT NULL DEFAULT '',
    kind VARCHAR(50) NOT NULL DEFAULT 'general', date VARCHAR(20) NOT NULL DEFAULT '', time VARCHAR(20) NOT NULL DEFAULT '',
    pid VARCHAR(64) NOT NULL DEFAULT '', cid VARCHAR(64) NOT NULL DEFAULT '', done {INT} NOT NULL DEFAULT 0,
    type VARCHAR(20) NOT NULL DEFAULT 'task', cancelled {INT} NOT NULL DEFAULT 0, days VARCHAR(20) NOT NULL DEFAULT '',
    end_time VARCHAR(20) NOT NULL DEFAULT '', until_date VARCHAR(20) NOT NULL DEFAULT '', skip {TEXT} NULL,
    after_id VARCHAR(64) NOT NULL DEFAULT '', shared {INT} NOT NULL DEFAULT 0,
    client_ts BIGINT NOT NULL DEFAULT 0, updated_ms BIGINT NOT NULL DEFAULT 0, is_deleted {INT} NOT NULL DEFAULT 0,
    PRIMARY KEY (id, user_id), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};
CREATE INDEX idx_items_user ON items (user_id, updated_ms);
CREATE INDEX idx_items_date ON items (user_id, date);

CREATE TABLE clients (id VARCHAR(64) NOT NULL, user_id INT UNSIGNED NOT NULL, name VARCHAR(255) NOT NULL DEFAULT '',
    phone VARCHAR(50) NOT NULL DEFAULT '', email VARCHAR(100) NOT NULL DEFAULT '', notes {TEXT} NULL,
    client_ts BIGINT NOT NULL DEFAULT 0, updated_ms BIGINT NOT NULL DEFAULT 0, is_deleted {INT} NOT NULL DEFAULT 0,
    PRIMARY KEY (id, user_id), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};
CREATE INDEX idx_clients_user ON clients (user_id, updated_ms);

CREATE TABLE categories (id VARCHAR(64) NOT NULL, user_id INT UNSIGNED NOT NULL, label VARCHAR(100) NOT NULL DEFAULT '',
    color VARCHAR(50) NOT NULL DEFAULT '', color_class VARCHAR(50) NOT NULL DEFAULT '', icon VARCHAR(50) NOT NULL DEFAULT '',
    client_ts BIGINT NOT NULL DEFAULT 0, updated_ms BIGINT NOT NULL DEFAULT 0, is_deleted {INT} NOT NULL DEFAULT 0,
    PRIMARY KEY (id, user_id), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};
CREATE INDEX idx_categories_user ON categories (user_id, updated_ms);

CREATE TABLE user_settings (user_id INT UNSIGNED NOT NULL, setting_key VARCHAR(100) NOT NULL, setting_value {TEXT} NULL,
    PRIMARY KEY (user_id, setting_key), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};

-- Every applied, conflicting or resolved change (status: applied | conflict | resolved; source: online | offline).
CREATE TABLE change_log (id {ID}, user_id INT UNSIGNED NOT NULL, entity_type VARCHAR(20) NOT NULL, entity_id VARCHAR(64) NOT NULL,
    action VARCHAR(10) NOT NULL, source VARCHAR(10) NOT NULL DEFAULT 'online', payload {TEXT} NULL,
    client_timestamp BIGINT NOT NULL DEFAULT 0, server_ts BIGINT NOT NULL DEFAULT 0, status VARCHAR(10) NOT NULL DEFAULT 'applied',
    conflict_details {TEXT} NULL, operation_id VARCHAR(64) NULL,
    UNIQUE (user_id, operation_id), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};
CREATE INDEX idx_change_log_status ON change_log (user_id, status);

-- Family space: a user belongs to at most one (role: owner | member | viewer).
CREATE TABLE spaces (id {ID}, name VARCHAR(100) NOT NULL, invite_code VARCHAR(16) NOT NULL UNIQUE,
    created_at TIMESTAMP NULL {NOW}){ENGINE};

CREATE TABLE space_members (user_id INT UNSIGNED NOT NULL PRIMARY KEY, space_id INT UNSIGNED NOT NULL,
    role VARCHAR(10) NOT NULL DEFAULT 'member', joined_ms BIGINT NOT NULL DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE, FOREIGN KEY (space_id) REFERENCES spaces (id) ON DELETE CASCADE){ENGINE};
CREATE INDEX idx_space_members_space ON space_members (space_id);

-- Reminders already sent (each once), the push signing key and the subscribed devices.
CREATE TABLE reminders (user_id INT UNSIGNED NOT NULL, ref VARCHAR(120) NOT NULL, title VARCHAR(300) NOT NULL,
    body VARCHAR(100) NOT NULL, created_at VARCHAR(19) NOT NULL,
    PRIMARY KEY (user_id, ref), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};

CREATE TABLE app_keys (name VARCHAR(20) NOT NULL PRIMARY KEY, value {TEXT} NOT NULL){ENGINE};

CREATE TABLE push_subscriptions (id {ID}, user_id INT UNSIGNED NOT NULL, endpoint {TEXT} NOT NULL,
    endpoint_hash CHAR(64) NOT NULL UNIQUE, timezone VARCHAR(64) NOT NULL, lang VARCHAR(5) NOT NULL DEFAULT 'en', created_at VARCHAR(19) NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};
CREATE INDEX idx_push_subscriptions_user ON push_subscriptions (user_id);
