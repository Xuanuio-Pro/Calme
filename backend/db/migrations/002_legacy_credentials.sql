-- Refuse ambiguous case-insensitive email accounts rather than merging identities.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_ci ON users(lower(email)) WHERE email IS NOT NULL;
-- Legacy placeholders contained plaintext. Force password recovery instead of retaining them.
UPDATE users SET password_hash=NULL WHERE password_hash LIKE 'hashed\_%' ESCAPE '\';
-- Invalidate pre-migration sessions and legacy raw reset links once.
UPDATE auth_refresh_tokens SET is_revoked=true, revoked_at=now() WHERE NOT is_revoked;
UPDATE password_reset_tokens SET is_used=true, used_at=now() WHERE NOT is_used;
