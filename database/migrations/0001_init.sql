-- Daftar schema. Portable placeholders (MySQL / SQLite): {ID} {TEXT} {INT} {NOW} {ENGINE}.
-- Synced rows: (id, user_id) is the key; client_ts = when the user edited it (ms), updated_ms = when the server stored it (ms).
-- user_id / space_id are INT UNSIGNED to match {ID} on MySQL (foreign keys need the same type).
CREATE TABLE IF NOT EXISTS users (id {ID}, username VARCHAR(50) NOT NULL UNIQUE, name VARCHAR(100) NOT NULL DEFAULT '',
    email VARCHAR(100) NOT NULL DEFAULT '', password_hash VARCHAR(255) NOT NULL, role VARCHAR(20) NOT NULL DEFAULT 'user',
    created_at TIMESTAMP NULL {NOW}){ENGINE};

CREATE TABLE IF NOT EXISTS projects (id VARCHAR(64) NOT NULL, user_id INT UNSIGNED NOT NULL, name VARCHAR(255) NOT NULL DEFAULT '',
    cid VARCHAR(64) NOT NULL DEFAULT '', phase {INT} NOT NULL DEFAULT 0, due VARCHAR(20) NOT NULL DEFAULT '', shared {INT} NOT NULL DEFAULT 0,
    client_ts BIGINT NOT NULL DEFAULT 0, updated_ms BIGINT NOT NULL DEFAULT 0, is_deleted {INT} NOT NULL DEFAULT 0,
    PRIMARY KEY (id, user_id), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};
CREATE INDEX idx_projects_user ON projects (user_id, updated_ms);

CREATE TABLE IF NOT EXISTS items (id VARCHAR(64) NOT NULL, user_id INT UNSIGNED NOT NULL, title VARCHAR(255) NOT NULL DEFAULT '',
    kind VARCHAR(50) NOT NULL DEFAULT 'general', date VARCHAR(20) NOT NULL DEFAULT '', time VARCHAR(20) NOT NULL DEFAULT '',
    pid VARCHAR(64) NOT NULL DEFAULT '', cid VARCHAR(64) NOT NULL DEFAULT '', done {INT} NOT NULL DEFAULT 0,
    type VARCHAR(20) NOT NULL DEFAULT 'task', cancelled {INT} NOT NULL DEFAULT 0, days VARCHAR(20) NOT NULL DEFAULT '',
    end_time VARCHAR(20) NOT NULL DEFAULT '', until_date VARCHAR(20) NOT NULL DEFAULT '', skip {TEXT} NULL,
    after_id VARCHAR(64) NOT NULL DEFAULT '', shared {INT} NOT NULL DEFAULT 0,
    client_ts BIGINT NOT NULL DEFAULT 0, updated_ms BIGINT NOT NULL DEFAULT 0, is_deleted {INT} NOT NULL DEFAULT 0,
    PRIMARY KEY (id, user_id), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};
CREATE INDEX idx_items_user ON items (user_id, updated_ms);
CREATE INDEX idx_items_date ON items (user_id, date);

CREATE TABLE IF NOT EXISTS clients (id VARCHAR(64) NOT NULL, user_id INT UNSIGNED NOT NULL, name VARCHAR(255) NOT NULL DEFAULT '',
    phone VARCHAR(50) NOT NULL DEFAULT '', email VARCHAR(100) NOT NULL DEFAULT '', notes {TEXT} NULL,
    client_ts BIGINT NOT NULL DEFAULT 0, updated_ms BIGINT NOT NULL DEFAULT 0, is_deleted {INT} NOT NULL DEFAULT 0,
    PRIMARY KEY (id, user_id), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};
CREATE INDEX idx_clients_user ON clients (user_id, updated_ms);

CREATE TABLE IF NOT EXISTS categories (id VARCHAR(64) NOT NULL, user_id INT UNSIGNED NOT NULL, label VARCHAR(100) NOT NULL DEFAULT '',
    color VARCHAR(50) NOT NULL DEFAULT '', color_class VARCHAR(50) NOT NULL DEFAULT '', icon VARCHAR(50) NOT NULL DEFAULT '',
    client_ts BIGINT NOT NULL DEFAULT 0, updated_ms BIGINT NOT NULL DEFAULT 0, is_deleted {INT} NOT NULL DEFAULT 0,
    PRIMARY KEY (id, user_id), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};
CREATE INDEX idx_categories_user ON categories (user_id, updated_ms);

CREATE TABLE IF NOT EXISTS user_settings (user_id INT UNSIGNED NOT NULL, setting_key VARCHAR(100) NOT NULL, setting_value {TEXT} NULL,
    PRIMARY KEY (user_id, setting_key), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};

-- Every applied, conflicting or resolved change (status: applied | conflict | resolved; source: online | offline).
CREATE TABLE IF NOT EXISTS change_log (id {ID}, user_id INT UNSIGNED NOT NULL, entity_type VARCHAR(20) NOT NULL, entity_id VARCHAR(64) NOT NULL,
    action VARCHAR(10) NOT NULL, source VARCHAR(10) NOT NULL DEFAULT 'online', payload {TEXT} NULL,
    client_timestamp BIGINT NOT NULL DEFAULT 0, server_ts BIGINT NOT NULL DEFAULT 0, status VARCHAR(10) NOT NULL DEFAULT 'applied',
    conflict_details {TEXT} NULL, operation_id VARCHAR(64) NULL,
    UNIQUE (user_id, operation_id), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};
CREATE INDEX idx_change_log_status ON change_log (user_id, status);

-- Family space: a user belongs to at most one (role: owner | member | viewer).
CREATE TABLE IF NOT EXISTS spaces (id {ID}, name VARCHAR(100) NOT NULL, invite_code VARCHAR(16) NOT NULL UNIQUE,
    created_at TIMESTAMP NULL {NOW}){ENGINE};

CREATE TABLE IF NOT EXISTS space_members (user_id INT UNSIGNED NOT NULL PRIMARY KEY, space_id INT UNSIGNED NOT NULL,
    role VARCHAR(10) NOT NULL DEFAULT 'member', joined_ms BIGINT NOT NULL DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE, FOREIGN KEY (space_id) REFERENCES spaces (id) ON DELETE CASCADE){ENGINE};
CREATE INDEX idx_space_members_space ON space_members (space_id);

-- Reminders already sent (each once), the push signing key and the subscribed devices.
CREATE TABLE IF NOT EXISTS reminders (user_id INT UNSIGNED NOT NULL, ref VARCHAR(120) NOT NULL, title VARCHAR(300) NOT NULL,
    body VARCHAR(100) NOT NULL, created_at VARCHAR(19) NOT NULL,
    PRIMARY KEY (user_id, ref), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};

CREATE TABLE IF NOT EXISTS app_keys (name VARCHAR(20) NOT NULL PRIMARY KEY, value {TEXT} NOT NULL){ENGINE};

CREATE TABLE IF NOT EXISTS push_subscriptions (id {ID}, user_id INT UNSIGNED NOT NULL, endpoint {TEXT} NOT NULL,
    endpoint_hash CHAR(64) NOT NULL UNIQUE, timezone VARCHAR(64) NOT NULL, lang VARCHAR(5) NOT NULL DEFAULT 'en', created_at VARCHAR(19) NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};
