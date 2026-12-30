-- Run by setup.sh as the owner after migrations. This login can read the
-- Workout data needed by pg_dump but cannot change it or create databases.
\set ON_ERROR_STOP on
\getenv password WORKOUT_BACKUP_PASSWORD
BEGIN;
SELECT NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'workout_backup') AS missing \gset
\if :missing
CREATE ROLE workout_backup LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
\else
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='workout_backup'
    AND rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
    AND shobj_description(oid,'pg_authid')='Workout automatic backups') THEN
    RAISE EXCEPTION 'Unexpected backup role, check permissions before proceeding';
  END IF;
END $$;
\endif
COMMENT ON ROLE workout_backup IS 'Workout automatic backups';
ALTER ROLE workout_backup PASSWORD :'password';
ALTER ROLE workout_backup SET default_transaction_read_only TO on;
GRANT CONNECT ON DATABASE workout TO workout_backup;
GRANT USAGE ON SCHEMA workout, workout_api TO workout_backup;
GRANT SELECT ON ALL TABLES IN SCHEMA workout, workout_api TO workout_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA workout TO workout_backup;
COMMIT;
