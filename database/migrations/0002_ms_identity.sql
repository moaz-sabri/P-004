-- Accounts come from MS: the project keeps only the MS id, the plan key and the MS session.
-- username/password_hash stay for compatibility (username = derived handle, password_hash = '').
ALTER TABLE users ADD COLUMN ms_uid VARCHAR(80) NULL;
ALTER TABLE users ADD COLUMN plan VARCHAR(40) NOT NULL DEFAULT 'user';
ALTER TABLE users ADD COLUMN ms_refresh VARCHAR(128) NULL;
ALTER TABLE users ADD COLUMN ms_checked_at BIGINT NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX idx_users_ms_uid ON users (ms_uid);
