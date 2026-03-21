-- Migration 020: RLS for email_verification_codes
ALTER TABLE email_verification_codes ENABLE ROW LEVEL SECURITY;

-- Intentionally no authenticated policies.
