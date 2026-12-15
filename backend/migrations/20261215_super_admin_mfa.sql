-- Additive, repeatable storage for authenticator enrollment.
CREATE TABLE IF NOT EXISTS company_user_mfa (
  company_user_id uuid PRIMARY KEY REFERENCES company_users(id) ON DELETE CASCADE,
  secret_ciphertext text NOT NULL,
  enabled_at timestamptz,
  last_counter bigint NOT NULL DEFAULT -1,
  created_at timestamptz NOT NULL DEFAULT now()
);
