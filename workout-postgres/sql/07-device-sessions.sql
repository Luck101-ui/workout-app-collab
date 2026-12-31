-- Add independent sign-ins without changing account codes or workout data.
\set ON_ERROR_STOP on
BEGIN;
SELECT pg_advisory_xact_lock(85031702);
SELECT NOT EXISTS (SELECT FROM workout.schema_migrations WHERE version=4) AS install_devices \gset
\if :install_devices
SET LOCAL search_path TO workout, pg_catalog;
CREATE TABLE device_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id text NOT NULL,
    generation integer NOT NULL,
    credential_hash text NOT NULL UNIQUE,
    label text NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
    client text NOT NULL CHECK (client IN ('web','ios')),
    signed_in_at timestamptz NOT NULL DEFAULT now(),
    seen_at timestamptz NOT NULL DEFAULT now(),
    synced_at timestamptz,
    FOREIGN KEY (account_id,generation) REFERENCES workspaces(account_id,generation) ON DELETE CASCADE
);
CREATE INDEX device_sessions_profile ON device_sessions(account_id,generation,seen_at DESC);
-- Administrator pairing links are short-lived, single-use and tied to the
-- issuing session. A session credential itself is never a sharing link.
CREATE TABLE device_links (
    session_id uuid PRIMARY KEY REFERENCES device_sessions(id) ON DELETE CASCADE,
    credential_hash text NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL
);
REVOKE ALL ON device_sessions, device_links FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON device_sessions, device_links TO workout_app;
CREATE FUNCTION workout.end_account_sessions() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
    DELETE FROM workout.device_sessions WHERE account_id=OLD.id;
    RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION workout.end_account_sessions() FROM PUBLIC;
CREATE TRIGGER clear_device_sessions AFTER UPDATE OF active,token_hash,generation ON accounts
    FOR EACH ROW WHEN (OLD.token_hash IS DISTINCT FROM NEW.token_hash OR
                        OLD.active IS DISTINCT FROM NEW.active OR OLD.generation IS DISTINCT FROM NEW.generation)
    EXECUTE FUNCTION workout.end_account_sessions();
INSERT INTO schema_migrations(version) VALUES (4);
\endif
COMMIT;
