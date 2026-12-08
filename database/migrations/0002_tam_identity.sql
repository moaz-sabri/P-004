-- Accounts come from TAM: the project keeps only the TAM id, the plan key and the TAM session.
-- username/password_hash stay for compatibility (username = derived handle, password_hash = '').
ALTER TABLE users ADD COLUMN tam_uid VARCHAR(80) NULL;
ALTER TABLE users ADD COLUMN plan VARCHAR(40) NOT NULL DEFAULT 'user';
ALTER TABLE users ADD COLUMN tam_refresh VARCHAR(128) NULL;
ALTER TABLE users ADD COLUMN tam_checked_at BIGINT NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX idx_users_tam_uid ON users (tam_uid);
