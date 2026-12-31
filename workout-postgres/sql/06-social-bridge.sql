BEGIN;
CREATE TABLE IF NOT EXISTS workout.friend_invitations (
    digest text PRIMARY KEY,
    issuer text NOT NULL REFERENCES workout.presence_people(id),
    recipient text REFERENCES workout.presence_people(id),
    expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS open_friend_invite ON workout.friend_invitations(issuer) WHERE recipient IS NULL;
CREATE TABLE IF NOT EXISTS workout.social_account_links (
    source_space text NOT NULL,
    source_generation integer NOT NULL,
    account_id text NOT NULL REFERENCES workout.accounts(id),
    generation integer NOT NULL,
    PRIMARY KEY (source_space,source_generation),
    revision bigint NOT NULL DEFAULT 0,
    UNIQUE (account_id,generation)
);
GRANT SELECT,INSERT,UPDATE,DELETE ON workout.friend_invitations TO workout_app;
GRANT SELECT,INSERT,UPDATE ON workout.social_account_links TO workout_app;
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname='workout_backup') THEN
        GRANT SELECT ON workout.friend_invitations, workout.social_account_links TO workout_backup;
    END IF;
END $$;
COMMIT;
