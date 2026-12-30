-- Runs once when the Docker volume is initialized.
\set ON_ERROR_STOP on
\getenv app_password WORKOUT_APP_PASSWORD
CREATE ROLE workout_app LOGIN PASSWORD :'app_password'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT CONNECT ON DATABASE workout TO workout_app;
GRANT USAGE ON SCHEMA workout TO workout_app;
GRANT SELECT ON workout.schema_migrations, workout.exercise_catalogue,
  workout.sessions, workout.session_exercises, workout.session_sets,
  workout.completed_workout_sets, workout.completed_workout_setup_values TO workout_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON workout.accounts, workout.workspaces,
  workout.entities, workout.history_imports, workout.social_preferences,
  workout.presence_people, workout.presence_links, workout.presence_invites, workout.presence_devices,
  workout.social_rules, workout.training_partner_choices, workout.social_items,
  workout.social_replies, workout.social_reports TO workout_app;
GRANT SELECT, INSERT ON workout.mutation_log, workout.account_events, workout.audit TO workout_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA workout TO workout_app;
REVOKE EXECUTE ON FUNCTION workout.seed_workspace(text,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION workout.seed_workspace(text,integer) TO workout_app;
ALTER ROLE workout_app IN DATABASE workout SET search_path TO workout, public;
