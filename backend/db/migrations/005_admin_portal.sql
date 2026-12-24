-- Administration portal: school years, class history, audit log and role names.

UPDATE roles SET name = 'Giáo viên quản lý', description = 'Giáo viên quản lý một trường' WHERE code = 'SCHOOL_ADMIN';
UPDATE roles SET name = 'Admin hệ thống', description = 'Quản lý toàn hệ thống' WHERE code = 'SYSTEM_ADMIN';

CREATE TABLE IF NOT EXISTS academic_years (
    id          BIGSERIAL PRIMARY KEY,
    name        VARCHAR(50) NOT NULL UNIQUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS semesters (
    id                BIGSERIAL PRIMARY KEY,
    academic_year_id  BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    name              VARCHAR(50) NOT NULL,
    starts_on         DATE NOT NULL,
    ends_on           DATE NOT NULL,
    CHECK (ends_on >= starts_on)
);
CREATE INDEX IF NOT EXISTS idx_semesters_year ON semesters (academic_year_id, starts_on);

-- Which class a pupil was in and when. A trigger fills it, so every way of moving a pupil is recorded.
CREATE TABLE IF NOT EXISTS student_class_history (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    class_id    BIGINT REFERENCES classes(id) ON DELETE SET NULL,
    class_name  VARCHAR(100) NOT NULL,
    started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_student_class_history ON student_class_history (user_id, started_at DESC);

CREATE OR REPLACE FUNCTION record_class_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW.class_id IS NOT DISTINCT FROM OLD.class_id THEN
            RETURN NULL;
        END IF;
        UPDATE student_class_history SET ended_at = now() WHERE user_id = NEW.user_id AND ended_at IS NULL;
    END IF;
    INSERT INTO student_class_history (user_id, class_id, class_name)
    SELECT NEW.user_id, c.id, c.name FROM classes c WHERE c.id = NEW.class_id;
    RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_student_class_history ON student_profiles;
CREATE TRIGGER trg_student_class_history AFTER INSERT OR UPDATE OF class_id ON student_profiles
    FOR EACH ROW EXECUTE FUNCTION record_class_change();

INSERT INTO student_class_history (user_id, class_id, class_name, started_at)
SELECT p.user_id, c.id, c.name, p.created_at
FROM student_profiles p JOIN classes c ON c.id = p.class_id
WHERE NOT EXISTS (SELECT 1 FROM student_class_history h WHERE h.user_id = p.user_id);

-- Who did what in the portal, exports included. Never holds letter contents or a reporter's identity.
CREATE TABLE IF NOT EXISTS audit_logs (
    id             BIGSERIAL PRIMARY KEY,
    at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    actor_user_id  BIGINT REFERENCES users(id) ON DELETE SET NULL,
    school_id      BIGINT REFERENCES schools(id) ON DELETE SET NULL,
    action         VARCHAR(50) NOT NULL,
    target         VARCHAR(200),
    detail         TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_at ON audit_logs (at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs (action, at DESC);

CREATE INDEX IF NOT EXISTS idx_mood_entries_date ON mood_entries (mood_date);
