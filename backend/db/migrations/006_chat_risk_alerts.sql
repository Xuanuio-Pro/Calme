-- Alerts about a student at risk of self-harm. The student is stored so that one conversation does not
-- alert again and again, and so that deleting the account also deletes the alerts that name them.
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS subject_user_id BIGINT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_notifications_subject ON notifications (subject_user_id, created_at DESC)
    WHERE subject_user_id IS NOT NULL;
