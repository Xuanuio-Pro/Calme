-- Additive migration. Run with db_init.py --migrate before starting new code.
ALTER TABLE users ADD COLUMN IF NOT EXISTS support_org_id BIGINT
    REFERENCES support_organizations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_users_support_org ON users(support_org_id);
INSERT INTO roles(code, name, description)
VALUES ('ORGANIZATION', 'To chuc ho tro', 'Chi xem bao cao gui den to chuc duoc lien ket')
ON CONFLICT(code) DO NOTHING;

CREATE TABLE IF NOT EXISTS account_action_tokens (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    purpose VARCHAR(20) NOT NULL CHECK (purpose IN ('reset', 'verify')),
    email VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_action_tokens_user ON account_action_tokens(user_id, purpose);
